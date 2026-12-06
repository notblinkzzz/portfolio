"use client";

import Image from "next/image";
import { animate } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { ArrowDownIcon, ArrowUpRightIcon, CloseIcon } from "@/components/Icon";

interface CvViewerProps {
  cvHref: string;
}

const CV_IMAGE = { src: "/assets/images/VENTURA_CV_2026.jpg", width: 1275, height: 1650 };
const RATIO = CV_IMAGE.width / CV_IMAGE.height;

/** The stream is a "rope" of overlapping circles laid along the curve, merged by the goo filter. */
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

/** A long, gentle sine for the trigger's liquid underline; the CSS loop shifts it by one period. */
const RIPPLE_PERIOD = 24;
const RIPPLE_PATH = (() => {
  let d = "M0 3";
  for (let x = 2; x <= 640; x += 2) d += ` L${x} ${(3 + 0.9 * Math.sin((x / RIPPLE_PERIOD) * Math.PI * 2)).toFixed(2)}`;
  return d;
})();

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
export function CvViewer({ cvHref }: CvViewerProps) {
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
  const beadRef = useRef<SVGCircleElement>(null);
  const beadDropRef = useRef<SVGCircleElement>(null);
  const ropeRefs = useRef<(SVGCircleElement | null)[]>([]);
  const ropeActive = useRef(0);
  const dripLayerRef = useRef<SVGSVGElement>(null);
  const dripRefs = useRef<(SVGPathElement | null)[]>([]);
  const frameRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const phase = useRef<Phase>("closed");
  const layoutRef = useRef<Layout | null>(null);
  const scene = useRef<Scene>({ bead: 0, head: 0, tail: 0, level: 0, drips: 0, settled: false });
  const frameRequest = useRef(0);
  const titleId = useId();
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gooId = `cv-goo-${idBase}`;
  const clipId = `cv-clip-${idBase}`;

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
    const layout = layoutRef.current;
    if (!layout) return;
    const { bead, head, tail, level, drips, settled } = scene.current;
    const { frame, curve, scale, start, spacing } = layout;
    const ropeScale = scale === 1 ? 1 : 0.8;

    if (!settled) {
      const amplitude = layout.waveAmplitude * Math.sqrt(Math.max(0, 1 - level)) * Math.min(1, level * 5);
      const d = liquidPath(frame, level, amplitude, time);
      liquidRef.current!.setAttribute("d", d);
      clipRef.current!.setAttribute("d", d);
    }

    // The drop gathers under the arrow and stretches down before it pinches off into the stream.
    const beadRadius = 14 * bead * ropeScale;
    setAttr(beadRef.current!, "cx", start.x.toFixed(1));
    setAttr(beadRef.current!, "cy", start.y.toFixed(1));
    setAttr(beadRef.current!, "r", beadRadius.toFixed(1));
    setAttr(beadDropRef.current!, "cx", start.x.toFixed(1));
    setAttr(beadDropRef.current!, "cy", (start.y + 18 * bead * ropeScale).toFixed(1));
    setAttr(beadDropRef.current!, "r", (10 * bead * ropeScale).toFixed(1));

    // Rope: circles from the head back to the tail, evenly spaced by arc length.
    const headS = head * curve.total;
    const tailS = tail * curve.total;
    const count = head > tail ? Math.min(ROPE_POOL, Math.floor((headS - tailS) / spacing) + 1) : 0;
    const circles = ropeRefs.current;
    for (let index = 0; index < count; index += 1) {
      const circle = circles[index];
      if (!circle) continue;
      const s = headS - index * spacing;
      const point = pointAt(curve, s);
      const along = curve.total ? s / curve.total : 0;
      const taper = 0.72 + 0.28 * along;
      const wobble = 2.6 * Math.sin(time * 0.011 + index * 0.75);
      const base = index === 0 ? HEAD_RADIUS * Math.max(0.3, Math.min(1, headS / HEAD_RAMP)) : ROPE_RADIUS * taper;
      circle.setAttribute("cx", point.x.toFixed(1));
      circle.setAttribute("cy", point.y.toFixed(1));
      circle.setAttribute("r", Math.max(0, (base + wobble) * ropeScale).toFixed(1));
    }
    for (let index = count; index < ropeActive.current; index += 1) {
      const circle = circles[index];
      if (circle) circle.setAttribute("r", "0");
    }
    ropeActive.current = count;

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

  function startLoop() {
    cancelAnimationFrame(frameRequest.current);
    const tick = (time: number) => {
      render(time);
      if (phase.current !== "closed") frameRequest.current = requestAnimationFrame(tick);
    };
    frameRequest.current = requestAnimationFrame(tick);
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
      cancelAnimationFrame(frameRequest.current);
      document.documentElement.removeAttribute("data-dialog-open");
      document.documentElement.removeAttribute("data-cv-viewer");
    };
  }, []);

  async function open(fromKeyboard: boolean) {
    const dialog = dialogRef.current;
    if (!dialog || phase.current !== "closed") return;
    phase.current = "opening";

    document.documentElement.setAttribute("data-dialog-open", "true");
    dialog.showModal();
    // showModal() focuses the first link (Download PDF), and on touch that showed a focus box.
    // Keyboard users land on Close; pointer and touch users get focus on the dialog itself, which shows no ring.
    openedByKeyboard.current = fromKeyboard;
    if (fromKeyboard) closeRef.current?.focus();
    else dialog.focus();
    computeLayout();
    // Draw the CV inside the SVG while it fills (native SVG clipping is far cheaper in Safari),
    // reusing the file the hidden HTML image already loaded.
    const htmlImage = frameRef.current!.querySelector("img");
    svgImageRef.current!.setAttribute("href", htmlImage?.currentSrc || htmlImage?.src || CV_IMAGE.src);
    scene.current = { bead: 0, head: 0, tail: 0, level: 0, drips: 0, settled: false };
    ropeActive.current = ROPE_POOL;
    setSettled(false);
    render(performance.now());
    startLoop();
    animate(barRef.current!, { opacity: 0, y: 8 }, { duration: 0 });

    await Promise.all([
      // Once the page is fully dimmed, pause its text-grain filters: re-filtering the page under the
      // animation every frame was the main cause of stutter on iOS.
      animate(dimRef.current!, { opacity: [0, 1] }, { duration: 0.35 }).then(() => {
        if (phase.current === "opening") document.documentElement.setAttribute("data-cv-viewer", "open");
      }),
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
      // Restore the page's grain just before the dim lifts.
      new Promise<void>((resolve) => window.setTimeout(resolve, 1200)).then(() => document.documentElement.removeAttribute("data-cv-viewer")),
    ]);

    dialog.close();
    document.documentElement.removeAttribute("data-dialog-open");
    phase.current = "closed";
    cancelAnimationFrame(frameRequest.current);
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
        onBlur={(event) => delete event.currentTarget.dataset.quietFocus}
        onKeyDown={(event) => delete event.currentTarget.dataset.quietFocus}
        onClick={(event) => void open(event.detail === 0)}
        aria-haspopup="dialog"
      >
        <span className="cv-trigger-label">
          View CV <ArrowUpRightIcon />
        </span>
        {/* Decorative liquid underline that slowly ripples. */}
        <svg className="cv-trigger-line" aria-hidden="true" focusable="false">
          <path d={RIPPLE_PATH} />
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
            <circle ref={beadRef} r={0} />
            <circle ref={beadDropRef} r={0} />
            {Array.from({ length: ROPE_POOL }, (_, index) => (
              <circle
                key={index}
                ref={(element) => {
                  ropeRefs.current[index] = element;
                }}
                r={0}
              />
            ))}
          </g>
          <image ref={svgImageRef} className="cv-viewer-svg-image" clipPath={`url(#${clipId})`} preserveAspectRatio="none" />
        </svg>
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
