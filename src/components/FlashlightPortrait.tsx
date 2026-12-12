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
  type PointerEvent,
} from "react";
import { PendingAsset } from "@/components/PendingAsset";
import { MAX_RINGS, WaterRipple } from "@/components/liquid/WaterRipple";
import type { SiteProfile } from "@/types/content";

interface FlashlightPortraitProps {
  portrait?: SiteProfile["portrait"];
}

const HOVER_RADIUS = 150;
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

type RippleStyle = CSSProperties & { "--ripple-size": string };

/** The flashlight's current centre and radius in px (its CSS custom properties animate, so read them live). */
function readLight(frame: HTMLElement, width: number, height: number): [number, number, number] {
  const style = getComputedStyle(frame);
  const toPx = (value: string, size: number) => {
    const number = parseFloat(value);
    if (Number.isNaN(number)) return size / 2;
    return value.trim().endsWith("%") ? (number / 100) * size : number;
  };
  const radius = parseFloat(style.getPropertyValue("--light-r")) || 0;
  return [toPx(style.getPropertyValue("--light-x"), width), toPx(style.getPropertyValue("--light-y"), height), radius];
}

/**
 * Greyscale portrait with a "colour flashlight": a soft circle of colour follows the pointer,
 * and a click, tap, Enter or Space drops a water-droplet ripple whose rings carry a band of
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
  const moveFrameRef = useRef(0);
  const waveFrameRef = useRef(0);
  const maskRef = useRef<{
    canvas: HTMLCanvasElement;
    bands: HTMLCanvasElement;
    alpha: Float32Array;
    image: ImageData;
  } | null>(null);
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

  const setLight = useCallback((values: { x?: string; y?: string; r?: number }) => {
    const frame = frameRef.current;
    if (!frame) return;
    if (values.x !== undefined) frame.style.setProperty("--light-x", values.x);
    if (values.y !== undefined) frame.style.setProperty("--light-y", values.y);
    if (values.r !== undefined) frame.style.setProperty("--light-r", `${values.r}px`);
  }, []);

  const paintPortrait = useCallback(() => {
    const frame = frameRef.current;
    const image = imageRef.current;
    const colourCanvas = colourCanvasRef.current;
    const greyCanvas = greyCanvasRef.current;
    if (!frame || !image || !colourCanvas || !greyCanvas || !image.complete || !image.naturalWidth) return;
    const sourceImage = image;

    const rect = frame.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const targetRatio = rect.width / rect.height;

    // Canvases are painted unfiltered: Safari ignores CanvasRenderingContext2D.filter, so the
    // greyscale and colour boost are applied with CSS filters on the canvas elements instead.
    function paintLayer(canvas: HTMLCanvasElement) {
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);

      if (targetRatio > 1) {
        const sourceWidth = sourceImage.naturalWidth;
        const sourceHeight = Math.min(sourceImage.naturalHeight, sourceWidth / 0.8);
        const destinationWidth = rect.height * (sourceWidth / sourceHeight);
        const destinationX = (rect.width - destinationWidth) / 2;
        const destinationRight = destinationX + destinationWidth;
        const backgroundStripWidth = Math.max(1, Math.round(sourceWidth * 0.1));

        // Extend the portrait's neutral edge across the wide frame without stretching the subject.
        context.save();
        context.translate(destinationX, 0);
        context.scale(-1, 1);
        context.drawImage(sourceImage, 0, 0, backgroundStripWidth, sourceHeight, 0, 0, destinationX, rect.height);
        context.restore();

        context.save();
        context.translate(rect.width, 0);
        context.scale(-1, 1);
        context.drawImage(
          sourceImage,
          sourceWidth - backgroundStripWidth,
          0,
          backgroundStripWidth,
          sourceHeight,
          0,
          0,
          rect.width - destinationRight,
          rect.height,
        );
        context.restore();

        context.drawImage(sourceImage, 0, 0, sourceWidth, sourceHeight, destinationX, 0, destinationWidth, rect.height);
      } else {
        const sourceRatio = sourceImage.naturalWidth / sourceImage.naturalHeight;
        let sourceX = 0;
        let sourceWidth = sourceImage.naturalWidth;
        let sourceHeight = sourceImage.naturalHeight;

        if (sourceRatio > targetRatio) {
          sourceWidth = sourceImage.naturalHeight * targetRatio;
          sourceX = (sourceImage.naturalWidth - sourceWidth) / 2;
        } else {
          sourceHeight = sourceImage.naturalWidth / targetRatio;
        }

        context.drawImage(sourceImage, sourceX, 0, sourceWidth, sourceHeight, 0, 0, rect.width, rect.height);
      }
    }

    paintLayer(colourCanvas);
    paintLayer(greyCanvas);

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

    const paintDecodedImage = async () => {
      if (!image?.complete || !image.naturalWidth) return;
      try {
        await image.decode();
      } catch {
        // A completed image can still be painted when decode is unavailable.
      }
      schedulePaint();
    };

    image?.addEventListener("load", schedulePaint);
    void paintDecodedImage();
    const observer = new ResizeObserver(schedulePaint);
    if (frameRef.current) observer.observe(frameRef.current);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      image?.removeEventListener("load", schedulePaint);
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
    const start = () => {
      if (started || !inView || !paintedRef.current) return;
      started = true;
      timers.push(
        window.setTimeout(() => {
          if (frame.dataset.hovering === "true" || ripplesRef.current.length) return;
          const { width, height } = frame.getBoundingClientRect();
          dropRippleRef.current?.(width * INTRO_RIPPLE_POINT.x, height * INTRO_RIPPLE_POINT.y);
        }, INTRO_RIPPLE_DELAY_MS),
      );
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
      onPaintedRef.current = null;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [portrait]);

  useEffect(
    () => () => {
      window.cancelAnimationFrame(moveFrameRef.current);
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
      const context = wave?.getContext("2d");
      if (!wave || !colour || !frame || !context) return;

      const { width, height } = frame.getBoundingClientRect();
      const maskWidth = Math.max(1, Math.round(width * MASK_SCALE));
      const maskHeight = Math.max(1, Math.round(height * MASK_SCALE));

      // Quarter-resolution mask: `alpha` holds how coloured each spot is (0..1).
      let mask = maskRef.current;
      if (!mask || mask.canvas.width !== maskWidth || mask.canvas.height !== maskHeight) {
        const canvas = document.createElement("canvas");
        const bands = document.createElement("canvas");
        canvas.width = bands.width = maskWidth;
        canvas.height = bands.height = maskHeight;
        const imageContext = canvas.getContext("2d");
        if (!imageContext) return;
        mask = {
          canvas,
          bands,
          alpha: new Float32Array(maskWidth * maskHeight),
          image: imageContext.createImageData(maskWidth, maskHeight),
        };
        maskRef.current = mask;
      }
      const maskContext = mask.canvas.getContext("2d");
      const bandContext = mask.bands.getContext("2d", { willReadFrequently: true });
      if (!maskContext || !bandContext) return;

      const now = performance.now();
      const elapsed = lastWaveTimeRef.current ? Math.min(100, now - lastWaveTimeRef.current) : 16;
      lastWaveTimeRef.current = now;

      // 1. Draw this frame's ring bands.
      bandContext.setTransform(1, 0, 0, 1, 0, 0);
      bandContext.clearRect(0, 0, maskWidth, maskHeight);
      bandContext.setTransform(MASK_SCALE, 0, 0, MASK_SCALE, 0, 0);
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
          const inner = Math.max(0, radius - BAND_HALF_WIDTH);
          const outer = radius + BAND_HALF_WIDTH;
          const gradient = bandContext.createRadialGradient(ripple.x, ripple.y, inner, ripple.x, ripple.y, outer);
          gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
          gradient.addColorStop(0.5, `rgba(0, 0, 0, ${alpha})`);
          gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
          bandContext.fillStyle = gradient;
          bandContext.beginPath();
          bandContext.arc(ripple.x, ripple.y, outer, 0, Math.PI * 2);
          bandContext.fill();
        }
      }

      // 2. Linear fade everywhere, then keep the strongest of (faded, new band).
      const bandPixels = ringsMoving ? bandContext.getImageData(0, 0, maskWidth, maskHeight).data : null;
      const step = elapsed / COLOUR_FADE_MS;
      const pixels = mask.image.data;
      let anyColour = false;
      for (let index = 0; index < mask.alpha.length; index++) {
        let value = mask.alpha[index] - step;
        if (bandPixels) {
          const band = (bandPixels[index * 4 + 3] / 255) * (1 + COLOUR_HOLD);
          if (band > value) value = band;
        }
        if (value < 0) value = 0;
        mask.alpha[index] = value;
        pixels[index * 4 + 3] = Math.min(1, value) * 255;
        if (value > 0) anyColour = true;
      }
      maskContext.putImageData(mask.image, 0, 0);
      // Says whether any ripple colour is showing (either drawing path), e.g. for tests.
      if (anyColour) frame.dataset.colour = "on";
      else delete frame.dataset.colour;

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
        water.setMask(mask.image.data, mask.image.width, mask.image.height);
        water.draw(rings, count, readLight(frame, width, height));
        frame.dataset.water = "on";
        if (ringsMoving || anyColour) {
          waveFrameRef.current = window.requestAnimationFrame(tick);
        } else {
          waveFrameRef.current = 0;
          lastWaveTimeRef.current = 0;
          delete frame.dataset.water;
        }
        return;
      }
      if (water && water.isLost) {
        waterRef.current = null;
        delete frame.dataset.water;
      }

      // 3b. Without WebGL2: show the colour photo only through the mask (scaled up smoothly).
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

  function pointInFrame(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: `${event.clientX - bounds.left}px`, y: `${event.clientY - bounds.top}px` };
  }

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

  function handlePointerEnter(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const frame = event.currentTarget;
    frame.dataset.hovering = "true";
    setLight({ ...pointInFrame(event), r: HOVER_RADIUS });
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const point = pointInFrame(event);
    window.cancelAnimationFrame(moveFrameRef.current);
    moveFrameRef.current = window.requestAnimationFrame(() => setLight(point));
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    delete event.currentTarget.dataset.hovering;
    setLight({ r: 0 });
  }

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
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleFrameClick}
      >
        <Image
          ref={imageRef}
          className="portrait-source-image"
          src={portrait.src}
          alt=""
          fill
          priority
          unoptimized
          sizes="(max-width: 900px) 92vw, 50vw"
          onLoad={() => paintPortrait()}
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
