"use client";

import Image from "next/image";
import { animate, cancelFrame, frame, type FrameData } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { ArrowDownIcon, ArrowUpRightIcon, CloseIcon } from "@/components/Icon";
import { LiquidCanvas, MAX_BALLS, cssColorToRgb } from "@/components/liquid/LiquidCanvas";

/** Keyboard focus only: after a click or tap the site hides focus styles (see layout.tsx and globals.css). */
const KEYBOARD_FOCUS = ':focus-visible:not(:where([data-focus-source="pointer"] *))';

interface CvViewerProps {
  cvHref: string;
  /** "link": small "View CV ↗" text link. "heading": an invisible button stretched over the CV heading,
   * with the arrow at its end and a larger liquid underline. */
  variant?: "link" | "heading";
}

const CV_IMAGE = { src: "/assets/images/VENTURA_CV_2026-v2.jpg", width: 1275, height: 1650 };
const RATIO = CV_IMAGE.width / CV_IMAGE.height;

/** The stream is a "rope" of overlapping circles laid along the curve, merged by the GPU liquid (or, as a
 * fallback without WebGL2, by the SVG goo filter). */
const ROPE_POOL = 140;
const ROPE_RADIUS = 17;
const HEAD_RADIUS = 26;
/** The head grows to full size over this many pixels, so the stream doesn't pop out over the label. */
const HEAD_RAMP = 70;
const CURVE_SAMPLES = 120;
/** How far inside the container's bottom-right corner the stream ends, so it merges with the liquid. */
const CORNER_INSET = 26;

/** Drips that hang under the CV once it's full: x as a fraction of the width, stem width, length (px), idle period (s). */
const DRIPS = [
  { x: 0.06, width: 22, length: 62, period: 3.1 },
  { x: 0.125, width: 14, length: 30, period: 2.6 },
  { x: 0.62, width: 16, length: 42, period: 3.6 },
  { x: 0.9, width: 20, length: 48, period: 3.3 },
];
const DRIP_ROOM_DESKTOP = 86;
const DRIP_ROOM_MOBILE = 52;

/** A long, gentle sine for the trigger's liquid underline; the CSS loop shifts it by one period (--ripple-shift). */
function ripplePath(amplitude: number, period: number, length: number) {
  const mid = amplitude + 2;
  let d = `M0 ${mid}`;
  for (let x = 2; x <= length; x += 2) d += ` L${x} ${(mid + amplitude * Math.sin((x / period) * Math.PI * 2)).toFixed(2)}`;
  return d;
}
const RIPPLE_LINK = ripplePath(0.9, 24, 640);
const RIPPLE_HEADING = ripplePath(2.2, 44, 1400);
/** Hover/focus speeds the ripple from its 3.2s loop to 1.8s; via playback rate, so it never jumps or stalls. */
const RIPPLE_FAST_RATE = 3.2 / 1.8;
/** The heading's surge waits until the row has been in view this long, so visitors take it in first. */
const SURGE_DELAY_MS = 2000;

type TweenOptions = {
  duration: number;
  delay?: number;
  ease?: [number, number, number, number] | "easeIn" | "easeOut";
  type?: "spring";
  bounce?: number;
};
type Phase = "closed" | "opening" | "open" | "closing";
interface Point {
  x: number;
  y: number;
}
interface Layout {
  frame: { left: number; top: number; width: number; height: number };
  /** Evenly spaced points along the stream's curve, with cumulative arc length. */
  curve: { points: Point[]; lengths: number[]; total: number };
  start: Point;
  scale: number;
  spacing: number;
  waveAmplitude: number;
}
/** Animated values the render loop draws from. */
interface Scene {
  bead: number;
  head: number;
  tail: number;
  level: number;
  drips: number;
  settled: boolean;
}

function quadratic(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

function sampleCurve(a: Point, c: Point, b: Point) {
  const points: Point[] = [];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i <= CURVE_SAMPLES; i += 1) {
    const point = quadratic(a, c, b, i / CURVE_SAMPLES);
    if (i > 0) total += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y);
    points.push(point);
    lengths.push(total);
  }
  return { points, lengths, total };
}

/** Point at arc length `s` along the sampled curve. */
function pointAt(curve: Layout["curve"], s: number): Point {
  const { points, lengths } = curve;
  if (s <= 0) return points[0];
  if (s >= curve.total) return points[points.length - 1];
  let index = 1;
  while (lengths[index] < s) index += 1;
  const span = lengths[index] - lengths[index - 1] || 1;
  const t = (s - lengths[index - 1]) / span;
  const a = points[index - 1];
  const b = points[index];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Liquid body of a frame filled to `level` (0–1) with a sloshing two-sine surface, in page coordinates. */
function liquidPath(frame: Layout["frame"], level: number, amplitude: number, time: number) {
  const { left, top, width, height } = frame;
  const surface = height * (1 - level);
  const phaseA = level * 9 + time * 0.0032;
  const phaseB = -level * 6 + time * 0.0021;
  const steps = 32;
  let d = `M${left} ${top + height} L${left} ${(top + surface).toFixed(1)}`;
  for (let i = 0; i <= steps; i += 1) {
    const x = (width * i) / steps;
    const u = x / width;
    const wave = 0.65 * Math.sin(u * Math.PI * 6 + phaseA) + 0.35 * Math.sin(u * Math.PI * 11 + phaseB);
    const y = Math.max(0, surface + amplitude * wave);
    d += ` L${(left + x).toFixed(1)} ${(top + y).toFixed(1)}`;
  }
  return `${d} L${left + width} ${top + height} Z`;
}

/** A drip hanging from the edge at y = `edge`: smooth shoulders, a thin neck and a teardrop bulb. */
function dripPath(cx: number, edge: number, width: number, length: number) {
  const half = width / 2;
  const neck = half * 0.62;
  const fillet = width * 1.3;
  const bulb = half * 0.95;
  const top = edge - 3;
  const bulbY = edge + Math.max(length, width * 0.5);
  return [
    `M${cx - half - fillet} ${top}`,
    `C${cx - half} ${top} ${cx - neck} ${edge + width * 0.35} ${cx - neck} ${edge + width * 0.8}`,
    `C${cx - neck} ${bulbY - bulb * 1.2} ${cx - bulb} ${bulbY - bulb * 0.9} ${cx - bulb} ${bulbY}`,
    `A${bulb} ${bulb} 0 0 0 ${cx + bulb} ${bulbY}`,
    `C${cx + bulb} ${bulbY - bulb * 0.9} ${cx + neck} ${bulbY - bulb * 1.2} ${cx + neck} ${edge + width * 0.8}`,
    `C${cx + neck} ${edge + width * 0.35} ${cx + half} ${top} ${cx + half + fillet} ${top}`,
    "Z",
  ].join(" ");
}

/** Appends a circle to a path as two arcs. Every circle winds the same way, so with the nonzero rule
 * the path fills the union of the circles, exactly like separate <circle> elements. */
function circleTo(d: string, cx: number, cy: number, r: number) {
  if (r <= 0.05) return d;
  const x = (cx - r).toFixed(1);
  const rr = r.toFixed(1);
  const dd = (r * 2).toFixed(1);
  return `${d}M${x} ${cy.toFixed(1)}a${rr} ${rr} 0 1 0 ${dd} 0a${rr} ${rr} 0 1 0 -${dd} 0`;
}

/** Writes an attribute only when its value changes, to keep per-frame DOM work low (notably on iOS). */
function setAttr(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

/**
 * "View CV" opens the CV image in a native <dialog>. Idle, the trigger's underline ripples like
 * liquid. On click a drop swells under the arrow and pinches off into a
 * watery stream that flows along a curve into a container, which fills with sloshing liquid that
 * reveals the CV; the stream drains in and drips hang under the CV, slowly stretching. Closing
 * reverses it. The whole CV always fits on screen without scrolling. By user decision all of this
 * plays even with reduced motion.
 */
export function CvViewer({ cvHref, variant = "link" }: CvViewerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const triggerBeadRef = useRef<HTMLSpanElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openedByKeyboard = useRef(false);
  const dimRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const gooRef = useRef<SVGFilterElement>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement>(null);
  const matrixRef = useRef<SVGFEColorMatrixElement>(null);
  const liquidRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const svgImageRef = useRef<SVGImageElement>(null);
  /** The drop and the whole stream are drawn as one path: one attribute write per frame instead of hundreds. */
  const streamRef = useRef<SVGPathElement>(null);
  /** Level last written to the liquid and clip paths, so the empty container isn't redrawn every frame. */
  const drawnLevel = useRef(-1);
  const dripLayerRef = useRef<SVGSVGElement>(null);
  const dripRefs = useRef<(SVGPathElement | null)[]>([]);
  const frameRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const phase = useRef<Phase>("closed");
  const layoutRef = useRef<Layout | null>(null);
  const scene = useRef<Scene>({ bead: 0, head: 0, tail: 0, level: 0, drips: 0, settled: false });
  const tickRef = useRef<((data: FrameData) => void) | null>(null);
  /** GPU liquid (WebGL2): draws the drop, stream and filling container, with the CV inside. Null where
   * WebGL2 is missing or its context was lost; the SVG goo path below then draws instead. */
  const liquidCanvasRef = useRef<HTMLCanvasElement>(null);
  const gpuLiquidRef = useRef<LiquidCanvas | null>(null);
  const liquidBalls = useRef(new Float32Array(MAX_BALLS * 3));
  const titleId = useId();
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gooId = `cv-goo-${idBase}`;
  const clipId = `cv-clip-${idBase}`;

  // Heading variant: once per page load, when the row first comes into view, a drop falls from the
  // arrow into the underline and the wave swells (CSS, keyed on data-surge), then it ripples as usual.
  useEffect(() => {
    const trigger = triggerRef.current;
    if (variant !== "heading" || !trigger || !("IntersectionObserver" in window)) return;
    let timer: number | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        window.clearTimeout(timer);
        timer = undefined;
        // Only after 2 continuous seconds in view; leaving early re-arms it for the next visit.
        if (!visible) return;
        timer = window.setTimeout(() => {
          if (phase.current !== "closed") return;
          observer.disconnect();
          trigger.dataset.surge = "play";
        }, SURGE_DELAY_MS);
      },
      { threshold: 0.6 },
    );
    observer.observe(trigger);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [variant]);

  /** Changes the ripple's speed without restarting it: changing animation-duration would jump its phase. */
  function setRippleSpeed(fast: boolean) {
    const path = triggerRef.current?.querySelector(".cv-trigger-line path");
    const ripple = path?.getAnimations().find((animation) => (animation as CSSAnimation).animationName === "cv-ripple");
    ripple?.updatePlaybackRate(fast ? RIPPLE_FAST_RATE : 1);
  }

  /** Sizes the frame so the bar, the whole CV and its drips fit in the viewport, and plans the stream's curve. */
  function computeLayout() {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const mobile = viewportWidth < 600;
    const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    const margin = mobile ? 14 : 28;
    const dripRoom = mobile ? DRIP_ROOM_MOBILE : DRIP_ROOM_DESKTOP;
    const bar = barRef.current!;
    const barHeight = bar.offsetHeight + 10;
    const availableWidth = viewportWidth - margin * 2;
    const availableHeight = viewportHeight - margin * 2 - barHeight - dripRoom;
    const height = Math.floor(Math.min(availableHeight, availableWidth / RATIO));
    const width = Math.floor(height * RATIO);
    const left = Math.round((viewportWidth - width) / 2);
    const top = Math.round(margin + barHeight + (availableHeight - height) / 2);

    const frame = frameRef.current!;
    frame.style.left = `${left}px`;
    frame.style.top = `${top}px`;
    frame.style.width = `${width}px`;
    frame.style.height = `${height}px`;
    bar.style.left = `${left}px`;
    bar.style.width = `${width}px`;
    bar.style.top = `${top - barHeight}px`;
    overlayRef.current!.setAttribute("viewBox", `0 0 ${viewportWidth} ${viewportHeight}`);
    dripLayerRef.current!.setAttribute("viewBox", `0 0 ${viewportWidth} ${viewportHeight}`);

    const image = svgImageRef.current!;
    image.setAttribute("x", String(left));
    image.setAttribute("y", String(top));
    image.setAttribute("width", String(width));
    image.setAttribute("height", String(height));

    // The stream starts just under the trigger's arrow, so it never covers the label.
    const bead = triggerBeadRef.current!.getBoundingClientRect();
    const start = { x: bead.left + bead.width / 2, y: bead.top + 4 };
    const end = { x: left + width - CORNER_INSET, y: top + height - CORNER_INSET };
    // Bow outward like a poured stream: drop first, then curve into the container's corner.
    const control = start.y > end.y ? { x: end.x + (start.x - end.x) * 0.15, y: start.y + 40 } : { x: start.x, y: end.y + 30 };
    const curve = sampleCurve(start, control, end);

    // Limit the goo filter to the area the liquid can reach; a full-screen blur is what made iOS stutter.
    const xs = [...curve.points.map((p) => p.x), left, left + width];
    const ys = [...curve.points.map((p) => p.y), top, top + height];
    const pad = 48;
    const goo = gooRef.current!;
    goo.setAttribute("x", String(Math.min(...xs) - pad));
    goo.setAttribute("y", String(Math.min(...ys) - pad));
    goo.setAttribute("width", String(Math.max(...xs) - Math.min(...xs) + pad * 2));
    goo.setAttribute("height", String(Math.max(...ys) - Math.min(...ys) + pad * 2));
    blurRef.current!.setAttribute("stdDeviation", touch ? "7" : "10");
    gpuLiquidRef.current?.setSize(viewportWidth, viewportHeight);
    gpuLiquidRef.current?.setTextureRect({ x: left, y: top, width, height });
    matrixRef.current!.setAttribute("values", touch ? "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6" : "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8");

    layoutRef.current = {
      frame: { left, top, width, height },
      curve,
      start,
      scale: mobile ? 0.6 : 1,
      spacing: touch ? 10 : 8,
      waveAmplitude: mobile ? 12 : 18,
    };
  }

  function render(time: number) {
    if (!layoutRef.current) return;
    const liquid = gpuLiquidRef.current;
    if (liquid && liquid.isLost) switchToSvgLiquid();
    if (liquid && !liquid.isLost) renderGpu(time);
    else renderSvg(time);
    renderDrips(time);
  }

  /** The drop, stream and container as GPU metaballs; only numbers change per frame. */
  function renderGpu(time: number) {
    const layout = layoutRef.current!;
    const liquid = gpuLiquidRef.current!;
    const { bead, head, tail, level, settled } = scene.current;
    const { frame, curve, scale, start } = layout;
    const ropeScale = scale === 1 ? 1 : 0.8;
    const balls = liquidBalls.current;
    let count = 0;
    const put = (x: number, y: number, r: number) => {
      if (r <= 0.05 || count >= MAX_BALLS) return;
      balls[count * 3] = x;
      balls[count * 3 + 1] = y;
      balls[count * 3 + 2] = r;
      count += 1;
    };
    put(start.x, start.y, 14 * bead * ropeScale);
    put(start.x, start.y + 18 * bead * ropeScale, 10 * bead * ropeScale);
    // Metaballs merge over wider gaps than the SVG circles, so the rope needs far fewer of them.
    const spacing = Math.max(layout.spacing, ROPE_RADIUS * ropeScale * 1.5);
    const headS = head * curve.total;
    const tailS = tail * curve.total;
    const ropeCount = head > tail ? Math.min(MAX_BALLS - 2, Math.floor((headS - tailS) / spacing) + 1) : 0;
    for (let index = 0; index < ropeCount; index += 1) {
      const s = headS - index * spacing;
      const point = pointAt(curve, s);
      const along = curve.total ? s / curve.total : 0;
      const taper = 0.72 + 0.28 * along;
      const wobble = 2.6 * Math.sin(time * 0.011 + (s / 8) * 0.75);
      const base = index === 0 ? HEAD_RADIUS * Math.max(0.3, Math.min(1, headS / HEAD_RAMP)) : ROPE_RADIUS * taper;
      put(point.x, point.y, Math.max(0, (base + wobble) * ropeScale));
    }
    if (!settled && level > 0) {
      liquid.setBox({
        left: frame.left,
        top: frame.top,
        width: frame.width,
        height: frame.height,
        level,
        amplitude: layout.waveAmplitude * Math.sqrt(Math.max(0, 1 - level)) * Math.min(1, level * 5),
        phaseA: level * 9 + time * 0.0032,
        phaseB: -level * 6 + time * 0.0021,
      });
    } else {
      // Settled: the crisp HTML image takes over, so the container isn't drawn.
      liquid.setBox(null);
    }
    liquid.draw(balls, count, time);
  }

  /** Fallback without WebGL2: SVG paths merged by the goo filter. */
  function renderSvg(time: number) {
    const layout = layoutRef.current!;
    const { bead, head, tail, level, settled } = scene.current;
    const { frame, curve, scale, start, spacing } = layout;
    const ropeScale = scale === 1 ? 1 : 0.8;

    if (!settled && !(level === 0 && drawnLevel.current === 0)) {
      drawnLevel.current = level;
      const amplitude = layout.waveAmplitude * Math.sqrt(Math.max(0, 1 - level)) * Math.min(1, level * 5);
      const d = liquidPath(frame, level, amplitude, time);
      liquidRef.current!.setAttribute("d", d);
      clipRef.current!.setAttribute("d", d);
    }

    // The drop gathers under the arrow and stretches down before it pinches off into the stream.
    let stream = circleTo("", start.x, start.y, 14 * bead * ropeScale);
    stream = circleTo(stream, start.x, start.y + 18 * bead * ropeScale, 10 * bead * ropeScale);

    // Rope: circles from the head back to the tail, evenly spaced by arc length.
    const headS = head * curve.total;
    const tailS = tail * curve.total;
    const count = head > tail ? Math.min(ROPE_POOL, Math.floor((headS - tailS) / spacing) + 1) : 0;
    for (let index = 0; index < count; index += 1) {
      const s = headS - index * spacing;
      const point = pointAt(curve, s);
      const along = curve.total ? s / curve.total : 0;
      const taper = 0.72 + 0.28 * along;
      const wobble = 2.6 * Math.sin(time * 0.011 + index * 0.75);
      const base = index === 0 ? HEAD_RADIUS * Math.max(0.3, Math.min(1, headS / HEAD_RAMP)) : ROPE_RADIUS * taper;
      stream = circleTo(stream, point.x, point.y, Math.max(0, (base + wobble) * ropeScale));
    }
    setAttr(streamRef.current!, "d", stream || "M0 0Z");
  }

  function renderDrips(time: number) {
    const layout = layoutRef.current!;
    const { drips } = scene.current;
    const { frame, scale } = layout;
    // Drips hang from the bottom edge and slowly stretch and relax, but never fall.
    dripRefs.current.forEach((drip, index) => {
      if (!drip) return;
      if (drips <= 0) {
        setAttr(drip, "d", "M0 0Z");
        return;
      }
      const spec = DRIPS[index];
      const stretch = 1 + 0.1 * Math.sin((time / 1000) * ((Math.PI * 2) / spec.period) + index * 1.7);
      const width = spec.width * scale * Math.min(1, drips * 1.4);
      const length = spec.length * scale * drips * stretch;
      drip.setAttribute("d", dripPath(frame.left + frame.width * spec.x, frame.top + frame.height, width, length));
    });
  }

  /** Sets up the GPU liquid on first open; keeps the SVG path where WebGL2 isn't available. */
  function ensureGpuLiquid() {
    const canvas = liquidCanvasRef.current;
    if (!canvas || gpuLiquidRef.current || dialogRef.current?.dataset.liquid === "svg") return;
    // Liquid edges are soft and the crisp HTML image takes over once settled, so 1.5× is plenty.
    const liquid = LiquidCanvas.create(canvas, { maxDpr: 1.5 });
    if (!liquid) return switchToSvgLiquid();
    gpuLiquidRef.current = liquid;
    dialogRef.current!.dataset.liquid = "gpu";
  }

  /** Falls back to the SVG goo liquid (no WebGL2, or its context was lost). */
  function switchToSvgLiquid() {
    gpuLiquidRef.current?.destroy();
    gpuLiquidRef.current = null;
    drawnLevel.current = -1;
    if (dialogRef.current) dialogRef.current.dataset.liquid = "svg";
  }

  /** The CV goes inside the filling container: the hidden HTML image, once it has loaded. */
  function prepareGpuLiquid() {
    const liquid = gpuLiquidRef.current;
    if (!liquid) return;
    liquid.setInk(cssColorToRgb(getComputedStyle(document.documentElement).getPropertyValue("--ink")));
    const image = frameRef.current!.querySelector("img");
    const layout = layoutRef.current!;
    const rect = { x: layout.frame.left, y: layout.frame.top, width: layout.frame.width, height: layout.frame.height };
    liquid.setTexture(null);
    if (!image) return;
    const upload = () => {
      if (gpuLiquidRef.current === liquid && !liquid.isLost) liquid.setTexture(image, rect, "box");
    };
    if (image.complete && image.naturalWidth) upload();
    else image.addEventListener("load", upload, { once: true });
  }

  /** Draws in Motion's frame loop, after it has updated the tweened values, so no frame shows stale values. */
  function startLoop() {
    stopLoop();
    const tick = (data: FrameData) => render(data.timestamp);
    tickRef.current = tick;
    frame.render(tick, true);
  }

  function stopLoop() {
    if (tickRef.current) cancelFrame(tickRef.current);
    tickRef.current = null;
  }

  /** Settled: the crisp HTML image replaces the clipped SVG copy, and the liquid layer is switched off. */
  function setSettled(settled: boolean) {
    scene.current.settled = settled;
    frameRef.current!.dataset.settled = String(settled);
    overlayRef.current!.dataset.active = String(!settled);
  }

  function tween(key: "bead" | "head" | "tail" | "level" | "drips", to: number, options: TweenOptions) {
    return animate(scene.current[key], to, {
      ...options,
      onUpdate: (value: number) => {
        scene.current[key] = value;
      },
    });
  }

  useEffect(() => {
    function relayout() {
      if (phase.current === "closed") return;
      computeLayout();
    }
    window.addEventListener("resize", relayout);
    window.addEventListener("orientationchange", relayout);
    return () => {
      window.removeEventListener("resize", relayout);
      window.removeEventListener("orientationchange", relayout);
      stopLoop();
      gpuLiquidRef.current?.destroy();
      gpuLiquidRef.current = null;
      document.documentElement.removeAttribute("data-dialog-open");
      document.documentElement.removeAttribute("data-cv-viewer");
    };
  }, []);

  async function open(fromKeyboard: boolean) {
    const dialog = dialogRef.current;
    if (!dialog || phase.current !== "closed") return;
    phase.current = "opening";

    document.documentElement.setAttribute("data-dialog-open", "true");
    // Pause the page's text grain before anything moves: the one-time restyle of the whole page used to
    // land mid-pour and cause a hitch. The page is about to sit under the dim anyway.
    document.documentElement.setAttribute("data-cv-viewer", "open");
    dialog.showModal();
    ensureGpuLiquid();
    // showModal() focuses the first link (Download PDF), and on touch that showed a focus box.
    // Keyboard users land on Close; pointer and touch users get focus on the dialog itself, which shows no ring.
    openedByKeyboard.current = fromKeyboard;
    if (fromKeyboard) closeRef.current?.focus();
    else dialog.focus();
    computeLayout();
    prepareGpuLiquid();
    // Draw the CV inside the SVG while it fills (native SVG clipping is far cheaper in Safari),
    // reusing the file the hidden HTML image already loaded.
    const htmlImage = frameRef.current!.querySelector("img");
    svgImageRef.current!.setAttribute("href", htmlImage?.currentSrc || htmlImage?.src || CV_IMAGE.src);
    scene.current = { bead: 0, head: 0, tail: 0, level: 0, drips: 0, settled: false };
    drawnLevel.current = -1;
    setSettled(false);
    render(performance.now());
    startLoop();
    animate(barRef.current!, { opacity: 0, y: 8 }, { duration: 0 });

    await Promise.all([
      // Once the page is fully dimmed, pause its text-grain filters: re-filtering the page under the
      // animation every frame was the main cause of stutter on iOS.
      animate(dimRef.current!, { opacity: [0, 1] }, { duration: 0.35 }),
      // 0. A drop gathers under the arrow, then shrinks away as it pinches off into the stream.
      tween("bead", 1, { duration: 0.35, ease: [0.3, 0, 0.3, 1.25] }).then(() =>
        tween("bead", 0, { duration: 0.3, delay: 0.05, ease: "easeIn" }),
      ),
      // 1. Pour: the stream runs from the drop into the container's corner.
      tween("head", 1, { duration: 0.95, delay: 0.3, ease: [0.45, 0.05, 0.35, 1] }),
      // 2. Fill: the container fills with sloshing liquid that reveals the CV.
      tween("level", 1, { duration: 1.8, delay: 0.9, ease: [0.35, 0, 0.2, 1] }),
      // 3. The stream drains into the container.
      tween("tail", 1, { duration: 0.8, delay: 1.8, ease: [0.5, 0, 0.4, 1] }),
      // 4. Drips grow out of the bottom edge with a slight elastic overshoot.
      tween("drips", 1, { type: "spring", bounce: 0.35, duration: 0.7, delay: 2.4 }),
    ]);
    if (phase.current !== "opening") return;
    setSettled(true);
    await animate(barRef.current!, { opacity: 1, y: 0 }, { duration: 0.3, ease: [0.22, 1, 0.36, 1] });
    if (phase.current === "opening") phase.current = "open";
  }

  async function close() {
    const dialog = dialogRef.current;
    if (!dialog || (phase.current !== "open" && phase.current !== "opening")) return;
    phase.current = "closing";

    await Promise.all([
      animate(barRef.current!, { opacity: 0, y: 8 }, { duration: 0.16, ease: "easeIn" }),
      tween("drips", 0, { duration: 0.3, ease: "easeIn" }),
    ]);
    setSettled(false);
    await Promise.all([
      tween("level", 0, { duration: 0.95, ease: [0.55, 0, 0.75, 0.25] }),
      // The stream flows back out of the corner and up the curve, gathering into a drop under the arrow.
      tween("tail", 0, { duration: 0.6, delay: 0.25, ease: [0.4, 0, 0.6, 1] }),
      tween("head", 0, { duration: 0.65, delay: 0.75, ease: [0.45, 0, 0.55, 1] }),
      tween("bead", 0.8, { duration: 0.3, delay: 1.1, ease: "easeOut" }).then(() =>
        tween("bead", 0, { duration: 0.25, ease: "easeIn" }),
      ),
      animate(dimRef.current!, { opacity: 0 }, { duration: 0.3, delay: 1.25 }),
    ]);

    dialog.close();
    document.documentElement.removeAttribute("data-dialog-open");
    phase.current = "closed";
    stopLoop();
    gpuLiquidRef.current?.clear();
    // Restore the page's grain only once nothing is animating.
    document.documentElement.removeAttribute("data-cv-viewer");
    // Focus returns to View CV either way; after a tap or click it carries no ring (cleared on blur).
    const trigger = triggerRef.current;
    if (trigger) {
      if (!openedByKeyboard.current) trigger.dataset.quietFocus = "true";
      trigger.focus({ focusVisible: openedByKeyboard.current } as FocusOptions);
    }
  }

  function handleDialogClick(event: React.MouseEvent<HTMLDialogElement>) {
    // Clicks outside the CV and its toolbar close the viewer.
    const target = event.target as Node;
    if (!frameRef.current?.contains(target) && !barRef.current?.contains(target)) void close();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="cv-viewer-trigger"
        onBlur={(event) => {
          delete event.currentTarget.dataset.quietFocus;
          setRippleSpeed(false);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(KEYBOARD_FOCUS)) setRippleSpeed(true);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setRippleSpeed(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch" && !event.currentTarget.matches(KEYBOARD_FOCUS)) setRippleSpeed(false);
        }}
        onKeyDown={(event) => delete event.currentTarget.dataset.quietFocus}
        onClick={(event) => void open(event.detail === 0)}
        aria-haspopup="dialog"
        data-variant={variant}
        onAnimationEnd={(event) => {
          // The surge ends with the underline's swell; mark it done so it never replays.
          if (event.animationName === "cv-swell") event.currentTarget.dataset.surge = "done";
        }}
      >
        {variant === "heading" ? (
          <>
            <span className="visually-hidden">View CV</span>
            <span className="cv-trigger-arrow" aria-hidden="true" data-line-unit="">
              <ArrowUpRightIcon />
            </span>
            {/* The one-time surge's drop. */}
            <span className="cv-trigger-drop" aria-hidden="true" />
          </>
        ) : (
          <span className="cv-trigger-label" data-line-unit="">
            View CV <ArrowUpRightIcon />
          </span>
        )}
        {/* Decorative liquid underline that slowly ripples. */}
        <svg className="cv-trigger-line" aria-hidden="true" focusable="false" data-line-unit="">
          <path d={variant === "heading" ? RIPPLE_HEADING : RIPPLE_LINK} />
        </svg>
        {/* Invisible anchor under the arrow where the pour's drop forms. */}
        <span ref={triggerBeadRef} className="cv-trigger-anchor" aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        className="cv-viewer"
        tabIndex={-1}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          void close();
        }}
        onClick={handleDialogClick}
      >
        <div ref={dimRef} className="cv-viewer-dim" aria-hidden="true" />
        <svg ref={overlayRef} className="cv-viewer-overlay" aria-hidden="true" focusable="false" data-active="true">
          <defs>
            <filter ref={gooRef} id={gooId} filterUnits="userSpaceOnUse">
              <feGaussianBlur ref={blurRef} in="SourceGraphic" stdDeviation="10" />
              <feColorMatrix ref={matrixRef} mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
            </filter>
            <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
              <path ref={clipRef} d="M0 0Z" />
            </clipPath>
          </defs>
          <g className="cv-viewer-liquid" filter={`url(#${gooId})`}>
            <path ref={liquidRef} d="M0 0Z" />
            <path ref={streamRef} className="cv-viewer-stream" d="M0 0Z" />
          </g>
          <image ref={svgImageRef} className="cv-viewer-svg-image" clipPath={`url(#${clipId})`} preserveAspectRatio="none" />
        </svg>
        <canvas ref={liquidCanvasRef} className="cv-viewer-liquid-canvas" aria-hidden="true" />
        <div ref={barRef} className="cv-viewer-bar">
          <p id={titleId} className="cv-viewer-title">Johanne Ventura — CV</p>
          <div className="cv-viewer-actions">
            <a className="text-link" href={cvHref} download>
              Download PDF <ArrowDownIcon />
            </a>
            <button ref={closeRef} type="button" className="text-button" onClick={() => void close()}>
              Close <CloseIcon />
            </button>
          </div>
        </div>
        <div ref={frameRef} className="cv-viewer-frame" data-settled="false">
          <Image
            className="cv-viewer-image"
            src={CV_IMAGE.src}
            alt="Johanne Ventura's one-page CV"
            width={CV_IMAGE.width}
            height={CV_IMAGE.height}
            sizes="(max-width: 600px) 94vw, 720px"
            loading="eager"
          />
        </div>
        {/* Drips sit above the frame so they flow seamlessly out of its bottom edge. */}
        <svg ref={dripLayerRef} className="cv-viewer-overlay cv-viewer-drips" aria-hidden="true" focusable="false">
          {DRIPS.map((drip, index) => (
            <path
              key={drip.x}
              ref={(element) => {
                dripRefs.current[index] = element;
              }}
              d="M0 0Z"
            />
          ))}
        </svg>
      </dialog>
    </>
  );
}
