"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { PendingAsset } from "@/components/PendingAsset";
import { MAX_RINGS, WaterRipple } from "@/components/liquid/WaterRipple";
import type { SiteProfile } from "@/types/content";
import { whenIntroClears } from "@/components/introState";

interface FlashlightPortraitProps {
  portrait?: SiteProfile["portrait"];
}

// The first-view ripple drops at the centre-right of the photo, shortly after it is painted.
const INTRO_RIPPLE_POINT = { x: 0.72, y: 0.5 };
const INTRO_RIPPLE_DELAY_MS = 350;

// Ring timing mirrors the CSS rings in globals.css (.portrait-ripple-ring).
const RING_DURATION_MS = 3800;
// One slow wave (user decision 2026-12-13; was three staggered rings).
const RING_DELAYS_MS = [0];
const RIPPLE_LIFETIME_MS = RING_DELAYS_MS[RING_DELAYS_MS.length - 1] + RING_DURATION_MS + 40;
const BAND_HALF_WIDTH = 20; // ~40px soft colour band
const BAND_INSET = 12; // the band glows just inside the white crest line
// Colour left behind by the rings holds briefly, then fades back to grey linearly over two
// seconds. Mask values above 1 act as the hold (displayed capped at 1).
const COLOUR_FADE_MS = 2000;
const COLOUR_HOLD = 0.35; // 0.35 × 2000ms ≈ 0.7s at full colour before fading
// The fade mask is soft, so it runs at a quarter resolution for per-pixel control.
const MASK_SCALE = 0.25;
/** Water surface height of a fresh ring (drives refraction and the glint); it fades as the ring spreads. */
const WATER_AMPLITUDE = 4.5;

/** How coloured each spot of the photo is, at MASK_SCALE. */
interface ColourMask {
  width: number;
  height: number;
  /** The running value per spot (above 1 = holding), and this frame's ring bands. */
  alpha: Float32Array;
  bands: Float32Array;
  /** What is drawn (0-255): one buffer, seen as clamped (to write) and plain bytes (to upload). */
  levels: Uint8ClampedArray;
  bytes: Uint8Array;
  /** Only for the fallback without WebGL2. */
  canvas: HTMLCanvasElement | null;
}

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
  start: number;
}

/** Cubic-bezier easing (same curve as the CSS ring animation). */
function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number) {
  const sample = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 20; i++) {
      const value = sample(p1x, p2x, t);
      if (Math.abs(value - x) < 1e-4) break;
      if (value < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sample(p1y, p2y, t);
  };
}

// Real ripples spread at a near-steady speed that eases off gently as they lose energy.
const ringEase = cubicBezier(0.3, 0.45, 0.45, 1);

/** Opacity curve mirrors the ring keyframes: 0.95 → 0.5 at 60% → 0. */
function ringOpacity(progress: number) {
  if (progress <= 0.6) return 0.95 - (0.45 * progress) / 0.6;
  return 0.5 * (1 - (progress - 0.6) / 0.4);
}

function createMask(width: number, height: number): ColourMask {
  const buffer = new ArrayBuffer(width * height);
  return {
    width,
    height,
    alpha: new Float32Array(width * height),
    bands: new Float32Array(width * height),
    levels: new Uint8ClampedArray(buffer),
    bytes: new Uint8Array(buffer),
    canvas: null,
  };
}

/**
 * Adds one ring's soft band to the mask: 0 at `inner` and `outer`, `strength` halfway between them.
 * Worked out directly for the spots under the ring; drawing it as a canvas gradient and reading the
 * pixels back every frame was the ripple's main cost.
 */
function addBand(mask: ColourMask, x: number, y: number, inner: number, outer: number, strength: number) {
  const { width, height, bands } = mask;
  const middle = (inner + outer) / 2;
  const half = (outer - inner) / 2;
  const top = Math.max(0, Math.floor((y - outer) * MASK_SCALE));
  const bottom = Math.min(height - 1, Math.ceil((y + outer) * MASK_SCALE));
  for (let row = top; row <= bottom; row += 1) {
    const dy = (row + 0.5) / MASK_SCALE - y;
    const reach = Math.sqrt(Math.max(0, outer * outer - dy * dy));
    const left = Math.max(0, Math.floor((x - reach) * MASK_SCALE));
    const right = Math.min(width - 1, Math.ceil((x + reach) * MASK_SCALE));
    for (let column = left; column <= right; column += 1) {
      const dx = (column + 0.5) / MASK_SCALE - x;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance <= inner || distance >= outer) continue;
      const band = strength * (1 - Math.abs(distance - middle) / half);
      const index = row * width + column;
      bands[index] += band * (1 - bands[index]);
    }
  }
}

/** Sets or removes a data attribute only when it changes, so a frame loop never restyles for nothing. */
function flag(element: HTMLElement, name: string, on: boolean) {
  if ((element.dataset[name] === "on") === on) return;
  if (on) element.dataset[name] = "on";
  else delete element.dataset[name];
}

type RippleStyle = CSSProperties & { "--ripple-size": string };

/**
 * How far (CSS px) the mirrored wall reaches under the photo. The photo rarely starts on a whole pixel, and
 * two soft edges that only touch leave a see-through column: a faint vertical line on each side.
 */
const EDGE_OVERLAP = 1;

/** The water shader can draw a circle of colour; the hover flashlight is gone, so it never does. */
const NO_LIGHT: [number, number, number] = [0, 0, 0];

/**
 * Draws the portrait (or any same-size version of it, such as its background-removed cutout) into a
 * frame of `width` × `height` CSS px: cover-cropped, or on wide frames centred with its neutral edges
 * mirrored out to the sides. The context must already be scaled to CSS px.
 */
export function drawPortraitPlacement(
  context: CanvasRenderingContext2D,
  source: HTMLImageElement,
  width: number,
  height: number,
) {
  const targetRatio = width / height;
  if (targetRatio > 1) {
    const sourceWidth = source.naturalWidth;
    const sourceHeight = Math.min(source.naturalHeight, sourceWidth / 0.8);
    const destinationWidth = height * (sourceWidth / sourceHeight);
    const destinationX = (width - destinationWidth) / 2;
    const destinationRight = destinationX + destinationWidth;
    const backgroundStripWidth = Math.max(1, Math.round(sourceWidth * 0.1));

    // Extend the portrait's neutral edge across the wide frame without stretching the subject.
    context.save();
    context.translate(destinationX + EDGE_OVERLAP, 0);
    context.scale(-1, 1);
    context.drawImage(source, 0, 0, backgroundStripWidth, sourceHeight, 0, 0, destinationX + EDGE_OVERLAP, height);
    context.restore();

    context.save();
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(
      source,
      sourceWidth - backgroundStripWidth,
      0,
      backgroundStripWidth,
      sourceHeight,
      0,
      0,
      width - destinationRight + EDGE_OVERLAP,
      height,
    );
    context.restore();

    context.drawImage(source, 0, 0, sourceWidth, sourceHeight, destinationX, 0, destinationWidth, height);
  } else {
    const sourceRatio = source.naturalWidth / source.naturalHeight;
    let sourceX = 0;
    let sourceWidth = source.naturalWidth;
    let sourceHeight = source.naturalHeight;

    if (sourceRatio > targetRatio) {
      sourceWidth = source.naturalHeight * targetRatio;
      sourceX = (source.naturalWidth - sourceWidth) / 2;
    } else {
      sourceHeight = source.naturalWidth / targetRatio;
    }

    context.drawImage(source, sourceX, 0, sourceWidth, sourceHeight, 0, 0, width, height);
  }
}

/**
 * Greyscale portrait (the hover "colour flashlight" was removed 2026-12-13; the Home liquid lens shows
 * the photo in colour instead). A click, tap, Enter or Space drops a water-droplet ripple whose rings carry a band of
 * colour across the photo. Only the bands are in colour, so the photo is grey again once the
 * rings pass. On first view a ripple drops at the centre-right to hint that the photo responds.
 * By the user's decision (2026-12-06, extended to the load ripple 2026-12-07) the droplet plays
 * for everyone, including reduced-motion users.
 */
export function FlashlightPortrait({ portrait }: FlashlightPortraitProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const colourCanvasRef = useRef<HTMLCanvasElement>(null);
  const greyCanvasRef = useRef<HTMLCanvasElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  /** WebGL water drawn over the photo while a ripple runs; undefined until first needed, null without WebGL2. */
  const waterCanvasRef = useRef<HTMLCanvasElement>(null);
  const waterRef = useRef<WaterRipple | null | undefined>(undefined);
  const ringBufferRef = useRef(new Float32Array(MAX_RINGS * 4));
  const waveFrameRef = useRef(0);
  const maskRef = useRef<ColourMask | null>(null);
  /** The frame's size (CSS px) and photo as last painted, so ripple frames never measure the page. */
  const paintRef = useRef({ width: 0, height: 0, ratio: 0, src: "" });
  /**
   * The file the browser picked for the photo, loaded again as a plain image (from its cache) to draw from.
   * A responsive <img> reports a natural size scaled to its layout, which doesn't match the file's pixels.
   */
  const photoRef = useRef<HTMLImageElement | null>(null);
  const lastWaveTimeRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const rippleIdRef = useRef(0);
  const paintedRef = useRef(false);
  const onPaintedRef = useRef<(() => void) | null>(null);
  const dropRippleRef = useRef<((x: number, y: number) => void) | null>(null);
  const hintId = useId();
  const ensureWaterRef = useRef<(() => void) | null>(null);

  const paintPortrait = useCallback(() => {
    const frame = frameRef.current;
    const photo = photoRef.current;
    const colourCanvas = colourCanvasRef.current;
    const greyCanvas = greyCanvasRef.current;
    if (!frame || !photo || !colourCanvas || !greyCanvas || !photo.naturalWidth) return;
    const sourceImage = photo;

    const rect = frame.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    // Load, decode and the first resize report all ask for a paint: once per size and photo is enough.
    const last = paintRef.current;
    if (
      paintedRef.current &&
      last.width === rect.width &&
      last.height === rect.height &&
      last.ratio === ratio &&
      last.src === photo.src
    ) {
      return;
    }
    paintRef.current = { width: rect.width, height: rect.height, ratio, src: photo.src };

    // Canvases are painted unfiltered: Safari ignores CanvasRenderingContext2D.filter, so the
    // greyscale and colour boost are applied with CSS filters on the canvas elements instead.
    function paintLayer(canvas: HTMLCanvasElement, painted?: HTMLCanvasElement) {
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const context = canvas.getContext("2d");
      if (!context) return;
      if (painted) {
        context.drawImage(painted, 0, 0);
        return;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);

      drawPortraitPlacement(context, sourceImage, rect.width, rect.height);
    }

    paintLayer(colourCanvas);
    paintLayer(greyCanvas, colourCanvas);

    const waveCanvas = waveCanvasRef.current;
    if (waveCanvas) {
      waveCanvas.width = colourCanvas.width;
      waveCanvas.height = colourCanvas.height;
      waveCanvas.style.width = `${rect.width}px`;
      waveCanvas.style.height = `${rect.height}px`;
    }
    const water = waterRef.current;
    if (water && !water.isLost) {
      water.setSize(rect.width, rect.height, colourCanvas.width, colourCanvas.height);
      water.setPhoto(colourCanvas);
    }

    paintedRef.current = true;
    // Tells the Home liquid lens the colour layer is (re)painted, so it can rebuild its texture.
    frame.dataset.painted = String(Date.now());
    onPaintedRef.current?.();
    // Set the water up while the page is idle, so compiling its shader and uploading the photo never
    // land on the frame of a tap.
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 200));
    idle(() => ensureWaterRef.current?.());
  }, []);

  // Paint once the image is decoded, and repaint on resize.
  useEffect(() => {
    if (!portrait) return;
    const image = imageRef.current;
    let animationFrame = 0;

    const schedulePaint = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(paintPortrait);
    };

    // Always decoded first (off the main thread): drawing a photo that isn't decoded yet does it on the spot
    // and freezes the page, mid page transition when arriving from another page.
    const paintDecodedImage = async () => {
      if (!image?.complete || !image.naturalWidth) return;
      const src = image.currentSrc || image.src;
      let photo = photoRef.current;
      if (photo?.src !== src) {
        photo = new window.Image();
        photo.src = src;
      }
      try {
        await photo.decode();
      } catch {
        // A completed image can still be painted when decode is unavailable.
      }
      // Another size may have been picked meanwhile; its own load paints it.
      if (!photo.naturalWidth || (image.currentSrc || image.src) !== src) return;
      photoRef.current = photo;
      schedulePaint();
    };

    image?.addEventListener("load", paintDecodedImage);
    void paintDecodedImage();
    // Before the first paint the decode above is on its way; after it, a new size repaints.
    const observer = new ResizeObserver(() => {
      if (paintedRef.current) schedulePaint();
    });
    if (frameRef.current) observer.observe(frameRef.current);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      image?.removeEventListener("load", paintDecodedImage);
      observer.disconnect();
    };
  }, [paintPortrait, portrait]);

  // The first time the portrait is in view (and painted, so the rings carry colour),
  // a water ripple drops at the centre-right of the photo. Plays under reduced motion too.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !portrait || !("IntersectionObserver" in window)) return;

    const timers = timersRef.current;
    let inView = false;
    let started = false;
    let stopIntroWait = () => {};
    const start = () => {
      if (started || !inView || !paintedRef.current) return;
      started = true;
      // Under Home's water intro the ripple waits for the water to clear, so it is seen.
      stopIntroWait = whenIntroClears(() => {
        timers.push(
          window.setTimeout(() => {
            if (ripplesRef.current.length) return;
            const { width, height } = frame.getBoundingClientRect();
            dropRippleRef.current?.(width * INTRO_RIPPLE_POINT.x, height * INTRO_RIPPLE_POINT.y);
          }, INTRO_RIPPLE_DELAY_MS),
        );
      });
    };
    onPaintedRef.current = start;

    const observer = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (!latest.isIntersecting) return;
        observer.disconnect();
        inView = true;
        start();
      },
      { threshold: 0.5 },
    );
    observer.observe(frame);
    return () => {
      observer.disconnect();
      stopIntroWait();
      onPaintedRef.current = null;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [portrait]);

  useEffect(
    () => () => {
      window.cancelAnimationFrame(waveFrameRef.current);
      waterRef.current?.destroy();
      waterRef.current = undefined;
    },
    [],
  );

  /** Sets the water up on the first ripple (with the photo as painted); null where WebGL2 is missing. */
  const ensureWater = useCallback(() => {
    if (waterRef.current !== undefined) return waterRef.current;
    const canvas = waterCanvasRef.current;
    const colour = colourCanvasRef.current;
    const frame = frameRef.current;
    const water = canvas ? WaterRipple.create(canvas) : null;
    waterRef.current = water;
    if (water && colour && frame && paintedRef.current) {
      const { width, height } = frame.getBoundingClientRect();
      water.setSize(width, height, colour.width, colour.height);
      water.setPhoto(colour);
    }
    return water;
  }, []);
  useEffect(() => {
    ensureWaterRef.current = ensureWater;
  }, [ensureWater]);

  /** Draw the colour bands for every active ring onto the wave canvas, one frame at a time. */
  const drawWaves = useCallback(() => {
    const tick = () => {
      const wave = waveCanvasRef.current;
      const colour = colourCanvasRef.current;
      const frame = frameRef.current;
      if (!wave || !colour || !frame) return;

      const { width, height } = paintRef.current.width ? paintRef.current : frame.getBoundingClientRect();
      const maskWidth = Math.max(1, Math.round(width * MASK_SCALE));
      const maskHeight = Math.max(1, Math.round(height * MASK_SCALE));

      // Quarter-resolution mask: `alpha` holds how coloured each spot is (0..1).
      let mask = maskRef.current;
      if (!mask || mask.width !== maskWidth || mask.height !== maskHeight) {
        mask = createMask(maskWidth, maskHeight);
        maskRef.current = mask;
      }

      const now = performance.now();
      const elapsed = lastWaveTimeRef.current ? Math.min(100, now - lastWaveTimeRef.current) : 16;
      lastWaveTimeRef.current = now;

      // 1. This frame's ring bands.
      mask.bands.fill(0);
      let ringsMoving = false;
      for (const ripple of ripplesRef.current) {
        for (const delay of RING_DELAYS_MS) {
          const progress = (now - ripple.start - delay) / RING_DURATION_MS;
          if (progress <= 0) {
            ringsMoving = true;
            continue;
          }
          if (progress >= 1) continue;
          ringsMoving = true;
          const radius = (ripple.size / 2) * ringEase(progress) - BAND_INSET;
          if (radius <= 0) continue;
          const alpha = Math.min(1, ringOpacity(progress) * 1.15);
          addBand(mask, ripple.x, ripple.y, Math.max(0, radius - BAND_HALF_WIDTH), radius + BAND_HALF_WIDTH, alpha);
        }
      }

      // 2. Linear fade everywhere, then keep the strongest of (faded, new band).
      const step = elapsed / COLOUR_FADE_MS;
      const { alpha: values, bands, levels } = mask;
      let anyColour = false;
      for (let index = 0; index < values.length; index++) {
        const band = bands[index] * (1 + COLOUR_HOLD);
        const value = Math.max(0, values[index] - step, band);
        values[index] = value;
        levels[index] = value * 255;
        if (value > 0) anyColour = true;
      }
      // Says whether any ripple colour is showing (either drawing path), e.g. for tests.
      flag(frame, "colour", anyColour);

      // 3a. Water (WebGL2): the photo refracted by the rings, with the flashlight and colour bands drawn in.
      const water = waterRef.current;
      if (water && water.ready) {
        const rings = ringBufferRef.current;
        let count = 0;
        for (const ripple of ripplesRef.current) {
          for (const delay of RING_DELAYS_MS) {
            const progress = (now - ripple.start - delay) / RING_DURATION_MS;
            if (progress <= 0 || progress >= 1 || count >= MAX_RINGS) continue;
            rings[count * 4] = ripple.x;
            rings[count * 4 + 1] = ripple.y;
            rings[count * 4 + 2] = (ripple.size / 2) * ringEase(progress);
            // The wave settles slowly as it spreads, like a drop on still water.
            rings[count * 4 + 3] = WATER_AMPLITUDE * Math.pow(1 - progress, 1.2) * Math.min(1, progress * 10);
            count += 1;
          }
        }
        water.setMask(mask.bytes, mask.width, mask.height);
        water.draw(rings, count, NO_LIGHT);
        flag(frame, "water", ringsMoving || anyColour);
        if (ringsMoving || anyColour) {
          waveFrameRef.current = window.requestAnimationFrame(tick);
        } else {
          waveFrameRef.current = 0;
          lastWaveTimeRef.current = 0;
        }
        return;
      }
      if (water && water.isLost) {
        waterRef.current = null;
        delete frame.dataset.water;
      }

      // 3b. Without WebGL2: show the colour photo only through the mask (scaled up smoothly).
      const context = wave.getContext("2d");
      mask.canvas ??= document.createElement("canvas");
      if (mask.canvas.width !== maskWidth || mask.canvas.height !== maskHeight) {
        mask.canvas.width = maskWidth;
        mask.canvas.height = maskHeight;
      }
      const maskContext = mask.canvas.getContext("2d");
      if (!context || !maskContext) return;
      const image = maskContext.createImageData(maskWidth, maskHeight);
      for (let index = 0; index < levels.length; index++) image.data[index * 4 + 3] = levels[index];
      maskContext.putImageData(image, 0, 0);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, wave.width, wave.height);
      context.imageSmoothingEnabled = true;
      context.drawImage(mask.canvas, 0, 0, wave.width, wave.height);
      context.globalCompositeOperation = "source-in";
      context.drawImage(colour, 0, 0);
      context.globalCompositeOperation = "source-over";

      if (ringsMoving || anyColour) {
        waveFrameRef.current = window.requestAnimationFrame(tick);
      } else {
        waveFrameRef.current = 0;
        lastWaveTimeRef.current = 0;
        context.clearRect(0, 0, wave.width, wave.height);
      }
    };
    waveFrameRef.current = window.requestAnimationFrame(tick);
  }, []);

  function dropRipple(x: number, y: number) {
    const id = ++rippleIdRef.current;
    const frame = frameRef.current;
    const bounds = frame?.getBoundingClientRect();
    // Rings spread to roughly the photo's width so the whole wave stays visible inside the frame.
    const size = bounds ? Math.max(bounds.width, bounds.height) * 1.15 : 600;
    const ripple = { id, x, y, size, start: performance.now() };
    ripplesRef.current = [...ripplesRef.current, ripple];
    setRipples(ripplesRef.current);
    ensureWater();
    if (!waveFrameRef.current) drawWaves();
    timersRef.current.push(
      window.setTimeout(() => {
        ripplesRef.current = ripplesRef.current.filter((item) => item.id !== id);
        setRipples(ripplesRef.current);
      }, RIPPLE_LIFETIME_MS),
    );
  }

  // Lets the first-view effect call the current dropRipple.
  useEffect(() => {
    dropRippleRef.current = dropRipple;
  });

  function handleFrameKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const { width, height } = event.currentTarget.getBoundingClientRect();
    dropRipple(width * 0.5, height * 0.4);
  }

  function handleFrameClick(event: React.MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    dropRipple(event.clientX - bounds.left, event.clientY - bounds.top);
  }

  if (!portrait) {
    return (
      <PendingAsset
        className="portrait-pending"
        label="Portrait pending"
        detail="The portrait will appear when an approved professional image is supplied."
      />
    );
  }

  return (
    <div className="portrait-block">
      <div
        ref={frameRef}
        className="portrait-frame"
        data-rippling={ripples.length > 0 ? "true" : "false"}
        role="button"
        tabIndex={0}
        aria-label={portrait.alt}
        aria-describedby={hintId}
        onKeyDown={handleFrameKeyDown}
        onClick={handleFrameClick}
      >
        <Image
          ref={imageRef}
          className="portrait-source-image"
          src={portrait.src}
          alt=""
          fill
          priority
          quality={90}
          // Stacked, the photo fills the column (620px at most). Beside the name the frame is wider than the
          // photo, which is drawn 4:5 at the frame's height: min(708px, 44vw).
          sizes="(max-width: 900px) min(92vw, 620px), min(567px, 36vw)"
        />
        <span id={hintId} className="visually-hidden">Activate for a water ripple effect.</span>
        <canvas ref={greyCanvasRef} className="portrait-grey" aria-hidden="true" />
        <canvas ref={colourCanvasRef} className="portrait-colour" aria-hidden="true" />
        <canvas ref={waveCanvasRef} className="portrait-wave" aria-hidden="true" />
        <canvas ref={waterCanvasRef} className="portrait-water" aria-hidden="true" />
        <span className="portrait-ripples" aria-hidden="true">
          {ripples.map((ripple) => (
            <span
              key={ripple.id}
              className="portrait-ripple"
              style={{ left: ripple.x, top: ripple.y, "--ripple-size": `${ripple.size}px` } as RippleStyle}
            >
              <span className="portrait-ripple-drop" />
              <span className="portrait-ripple-ring" />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
