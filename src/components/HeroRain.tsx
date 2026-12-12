"use client";

import { useEffect, useRef } from "react";
import { RainCanvas, WATER_COLUMNS } from "@/components/liquid/RainCanvas";

/** The water rises to this fraction of the hero's height, then the rain stops. */
const MAX_LEVEL = 0.3;
/** Seconds of rain (while the hero is on screen) to reach MAX_LEVEL. */
const FILL_SECONDS = 28;
/** After the last drop sets off, how long until every streak has fallen out of view. */
const LAST_DROP_S = 3;

// Wave simulation (a row of water columns joined by springs: waves travel, reflect off the sides
// and settle). Units: columns and seconds; heights in CSS px, positive = lower. Columns are about
// COLUMN_PX apart on every screen, so waves keep the same rounded shape on a phone as on desktop.
const COLUMN_PX = 14;
const SUBSTEP = 1 / 120;
const STIFFNESS = 900; // wave speed² (30 columns/s: a wave crosses the hero in about 3s)
const DAMPING = 0.65;
const RESTORE = 1;
/** Viscosity: smooths neighbouring columns' motion, so the surface stays rounded (no kinks). */
const VISCOSITY = 0.18;

// Kept for as long as the page is open (client navigation away and back keeps the level);
// a reload starts dry again.
const state = { level: 0, stopped: false };

/**
 * Rain on the hero, with water that slowly builds up (user decisions, 2026-12-13). Streaks and
 * water are drawn white on one GPU canvas blended with `difference`, so whatever they overlap
 * flips: white text turns black, the dark page turns white (and the reverse in the light theme).
 * Drops ripple the surface; once the water reaches 30% of the hero the rain stops and the water
 * keeps a gentle swell. Kept light: drawing pauses while the hero is off screen or the tab is
 * hidden, and after the rain only the water's strip is redrawn, at 30 frames a second (its motion
 * is slow). Off under reduced motion.
 */
export function HeroRain() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const hero = host?.parentElement;
    if (!host || !hero) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let teardown: (() => void) | null = null;
    const sync = () => {
      teardown?.();
      teardown = reduceMotion.matches ? null : start(host, hero);
    };
    sync();
    reduceMotion.addEventListener("change", sync);
    return () => {
      reduceMotion.removeEventListener("change", sync);
      teardown?.();
    };
  }, []);

  return <div ref={hostRef} className="hero-rain" aria-hidden="true" />;
}

function start(host: HTMLDivElement, hero: HTMLElement) {
  const canvas = document.createElement("canvas");
  host.appendChild(canvas);
  const created = RainCanvas.create(canvas);
  if (!created) {
    canvas.remove();
    return null;
  }
  const rain: RainCanvas = created;

  let width = 1;
  let height = 1;
  let frame = 0;
  let onScreen = false;
  let lastTime = 0;
  // The clock only runs while drawing, so drops resume where they were.
  let clock = 0;
  let stopAt = state.stopped ? -1e9 : 1e9;
  let carry = 0;
  let scissored = false;
  const heights = new Float32Array(WATER_COLUMNS);
  const speeds = new Float32Array(WATER_COLUMNS);
  const shown = new Float32Array(WATER_COLUMNS);
  const blurred = new Float32Array(WATER_COLUMNS);
  let columns = WATER_COLUMNS;
  const limit = () => Math.max(10, Math.min(height * 0.09, 70));

  /** Push the surface around one column (a smooth bump, not a spike): positive pushes it down. */
  function disturb(centre: number, spread: number, amount: number) {
    const reach = Math.ceil(spread * 3);
    for (let i = Math.max(0, Math.floor(centre) - reach); i <= Math.min(columns - 1, Math.ceil(centre) + reach); i += 1) {
      const d = (i - centre) / spread;
      speeds[i] += amount * Math.exp(-d * d);
    }
  }

  function simulate(dt: number) {
    const last = columns - 1;
    const raining = !state.stopped || clock < stopAt + 1;
    // Always a swell (slow travelling waves), so the water never looks frozen; once full it is
    // calmer, with a third, long gentle wave.
    const full = raining ? 0 : 1;
    const swell = 1 - 0.25 * full;
    // Sized to the width (about two crests on any screen), so a phone sees waves, not a tilt.
    const across = (Math.PI * 2) / last;
    for (let i = 0; i <= last; i += 1) {
      speeds[i] +=
        (swell * (34 * Math.sin(i * across * 2.3 + clock * 1.15) + 26 * Math.sin(i * across * 1.1 - clock * 0.72)) +
          full * 14 * Math.sin(i * across * 0.55 + clock * 0.45)) *
        dt;
    }
    // Raindrops land and ripple the surface; after the rain, the odd drip.
    // (As many per pixel of width on every screen, so a phone isn't pocked more than desktop.)
    const drops = (raining ? 4 * dt * 60 * 0.08 : 0.03 * dt * 60) * (columns / WATER_COLUMNS);
    if (Math.random() < drops) disturb(Math.random() * columns, raining ? 1.2 : 2.5, raining ? 60 + Math.random() * 80 : 25 + Math.random() * 15);
    carry += dt;
    while (carry >= SUBSTEP) {
      carry -= SUBSTEP;
      for (let i = 0; i <= last; i += 1) {
        const left = heights[i > 0 ? i - 1 : 0];
        const right = heights[i < last ? i + 1 : last];
        const force = STIFFNESS * (left + right - 2 * heights[i]) - DAMPING * speeds[i] - RESTORE * heights[i];
        speeds[i] += force * SUBSTEP;
      }
      for (let i = 0; i <= last; i += 1) {
        blurred[i] = speeds[i] + VISCOSITY * (speeds[i > 0 ? i - 1 : 0] + speeds[i < last ? i + 1 : last] - 2 * speeds[i]);
      }
      for (let i = 0; i <= last; i += 1) {
        speeds[i] = blurred[i];
        heights[i] += speeds[i] * SUBSTEP;
      }
    }
  }

  function render(now: number) {
    const surface = height * (1 - state.level);
    const settled = state.stopped && clock > stopAt + LAST_DROP_S;
    // Once the last streak has fallen, only the water's strip is redrawn (one full frame first).
    const from = settled && scissored ? surface - limit() - 6 : undefined;
    // Soft limit: big swells round off smoothly instead of flattening against a hard cap.
    const max = limit();
    for (let i = 0; i < columns; i += 1) shown[i] = max * Math.tanh(heights[i] / max);
    rain.draw({ time: clock, stop: stopAt, surface, waves: shown, columns, from }, now);
    if (settled) scissored = true;
  }

  function step(now: number) {
    const dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    clock += dt;
    if (!state.stopped) {
      state.level = Math.min(MAX_LEVEL, state.level + (MAX_LEVEL / FILL_SECONDS) * dt);
      if (state.level >= MAX_LEVEL) {
        state.stopped = true;
        stopAt = clock;
      }
    }
    simulate(dt);
    render(now);
  }

  function loop(now: number) {
    frame = 0;
    if (rain.isLost) return;
    // After the rain the water's slow swell needs only 30 frames a second.
    const settled = state.stopped && clock > stopAt + LAST_DROP_S;
    if (!settled || !lastTime || now - lastTime > 30) step(now);
    frame = window.requestAnimationFrame(loop);
  }

  function run() {
    if (frame || !onScreen || document.hidden) return;
    lastTime = 0;
    rain.resetClock();
    frame = window.requestAnimationFrame(loop);
  }

  function pause() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  }

  const resize = new ResizeObserver(() => {
    const rect = host.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const next = Math.max(16, Math.min(WATER_COLUMNS, Math.round(width / COLUMN_PX)));
    if (next !== columns) {
      // Keep the current surface, resampled to the new spacing.
      const old = Float32Array.from(heights.subarray(0, columns));
      for (let i = 0; i < next; i += 1) {
        const f = (i / (next - 1)) * (columns - 1);
        const j = Math.floor(f);
        const k = Math.min(columns - 1, j + 1);
        heights[i] = old[j] + (old[k] - old[j]) * (f - j);
        speeds[i] = 0;
      }
      columns = next;
    }
    rain.setSize(width, height);
    // A resized canvas is blank: draw it whole once.
    scissored = false;
    render(0);
  });
  resize.observe(host);

  const view = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) run();
    else pause();
  });
  view.observe(hero);

  const onVisibility = () => (document.hidden ? pause() : run());
  document.addEventListener("visibilitychange", onVisibility);


  host.dataset.ready = "true";

  return () => {
    pause();
    resize.disconnect();
    view.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    rain.destroy();
    canvas.remove();
    delete host.dataset.ready;
  };
}
