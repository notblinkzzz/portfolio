"use client";

import { useEffect, useRef } from "react";
import { cssColorToRgb } from "@/components/liquid/LiquidCanvas";
import { SweepWater } from "@/components/liquid/SweepWater";

/**
 * The water that rises over the screen between pages (2026-12-13). A fixed element named
 * `page-sweep` for view transitions; it rests off screen, so only its live snapshot inside a
 * transition ever shows. Where WebGL2 works it holds a canvas drawn by SweepWater and sets
 * data-page-sweep="water" on <html>, which tells the CSS to hold the snapshot still while the shader
 * moves the water. Otherwise the CSS gradient band sweeps up instead (see "Page transition" in
 * globals.css). PageTransition calls playPageSweep() as each transition starts.
 */
let water: SweepWater | null = null;
let frame = 0;
let release = 0;

/** Matches the CSS sweep's cubic-bezier(0.65, 0, 0.35, 1) closely enough. */
function ease(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function readMs(styles: CSSStyleDeclaration, name: string, fallback: number) {
  const value = styles.getPropertyValue(name).trim();
  const ms = parseFloat(value);
  if (!Number.isFinite(ms)) return fallback;
  return value.endsWith("ms") ? ms : ms * 1000;
}

export function playPageSweep() {
  const sweep = water;
  if (!sweep || sweep.isLost) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const canvasColor = cssColorToRgb(styles.getPropertyValue("--canvas"));
  const ink = cssColorToRgb(styles.getPropertyValue("--ink"));
  const glow = canvasColor.map((c, i) => c + (ink[i] - c) * 0.16) as [number, number, number];
  // The water rises over --page-rise-duration and then stays full (the last frame stays on the canvas)
  // while the CSS fades it away over the rest of --page-sweep-duration.
  const rise = readMs(styles, "--page-rise-duration", 900);
  const total = Math.max(rise, readMs(styles, "--page-sweep-duration", 1250));
  sweep.setSize(window.innerWidth, window.innerHeight);

  window.cancelAnimationFrame(frame);
  window.clearTimeout(release);
  const start = performance.now();
  const step = (now: number) => {
    const elapsed = Math.max(0, now - start);
    const t = Math.min(1, elapsed / rise);
    sweep.draw({ progress: ease(t), time: elapsed / 1000, water: canvasColor, glow });
    if (t < 1) frame = window.requestAnimationFrame(step);
    // Done: one pixel, so the canvas holds no GPU memory between pages.
    else release = window.setTimeout(() => sweep.setSize(1, 1), Math.max(0, total - elapsed) + 50);
  };
  // The first frame now, so the snapshot never shows a stale one.
  step(start);
}

export function PageSweep() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const root = document.documentElement;
    // Set up once the page is idle, so it never competes with the first paint.
    const setUp = () => {
      water = SweepWater.create(canvas);
      if (!water) return;
      water.setSize(1, 1);
      water.onLost = () => {
        root.removeAttribute("data-page-sweep");
        water = null;
      };
      root.setAttribute("data-page-sweep", "water");
    };
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle ? window.requestIdleCallback(setUp, { timeout: 2000 }) : window.setTimeout(setUp, 300);

    return () => {
      if (hasIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(release);
      water?.destroy();
      water = null;
      root.removeAttribute("data-page-sweep");
    };
  }, []);

  return (
    <div className="page-sweep" aria-hidden="true">
      <canvas ref={canvasRef} className="page-sweep-canvas" />
    </div>
  );
}
