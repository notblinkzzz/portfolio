"use client";

import { useEffect, useRef } from "react";
import { readCssMs } from "@/components/cssTime";
import { cssColorToRgb } from "@/components/liquid/LiquidCanvas";
import { SweepWater } from "@/components/liquid/SweepWater";

/**
 * Home's first-load intro (user decision, 2026-12-13): once per visit, the page opens full of water
 * and its U-shaped, rippling surface drains down the screen over about 1s, uncovering the hero. The
 * header stays above it. The same shader as the page transition (SweepWater) draws it, run in reverse;
 * without WebGL2 a CSS band with the same U edge drains instead. The inline script in layout.tsx
 * decides whether it plays (Home, first load of the tab's visit, no reduced motion) and sets
 * data-intro="play" before the first paint, so the hero never flashes first. If this script never
 * runs, the CSS fades the cover away on its own after a few seconds.
 */
const CLEARING_AT = 0.3; // progress at which the hero's top is uncovered: reveals may start

/** Matches the CSS band's cubic-bezier(0.65, 0, 0.35, 1) closely enough. */
function ease(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function IntroWater() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || root.getAttribute("data-intro") !== "play") return;

    const styles = getComputedStyle(root);
    const duration = readCssMs(styles, "--intro-duration", 1000);
    let frame = 0;
    let done = false;
    const water = SweepWater.create(canvas);

    const finish = () => {
      if (done) return;
      done = true;
      window.cancelAnimationFrame(frame);
      root.removeAttribute("data-intro");
      delete host.dataset.mode;
      water?.dispose();
    };

    root.setAttribute("data-intro", "draining");
    const band = host.querySelector<HTMLElement>(".intro-band");

    if (water) {
      host.dataset.mode = "water";
      const canvasColor = cssColorToRgb(styles.getPropertyValue("--canvas"));
      const ink = cssColorToRgb(styles.getPropertyValue("--ink"));
      const glow = canvasColor.map((c, i) => c + (ink[i] - c) * 0.16) as [number, number, number];
      water.setSize(window.innerWidth, window.innerHeight);
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = Math.max(0, now - start);
        const t = Math.min(1, elapsed / duration);
        // The shader's progress 1 is "all water"; draining runs it backwards.
        water.draw({ progress: 1 - ease(t), time: elapsed / 1000, water: canvasColor, glow });
        if (t >= CLEARING_AT && root.getAttribute("data-intro") === "draining") root.setAttribute("data-intro", "clearing");
        if (t < 1) frame = window.requestAnimationFrame(step);
        else finish();
      };
      step(start);
    } else {
      // The CSS band drains (see "Home intro" in globals.css).
      const clearing = window.setTimeout(() => {
        if (!done) root.setAttribute("data-intro", "clearing");
      }, duration * CLEARING_AT);
      band?.addEventListener("animationend", finish, { once: true });
      const fallback = window.setTimeout(finish, duration + 500);
      return () => {
        window.clearTimeout(clearing);
        window.clearTimeout(fallback);
        band?.removeEventListener("animationend", finish);
        if (!done) root.setAttribute("data-intro", "play");
      };
    }

    return () => {
      // Unmounted mid-intro (React's development double-run): put it back so the next run plays it.
      window.cancelAnimationFrame(frame);
      if (!done) {
        root.setAttribute("data-intro", "play");
        delete host.dataset.mode;
        water?.destroy();
      }
    };
  }, []);

  return (
    <div ref={hostRef} className="intro-water" aria-hidden="true">
      <span className="intro-band" />
      <canvas ref={canvasRef} className="intro-canvas" />
    </div>
  );
}
