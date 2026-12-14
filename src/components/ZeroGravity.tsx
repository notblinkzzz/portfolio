"use client";

import { useEffect, useRef } from "react";
import { type BaseLetter, measureLetters } from "@/components/letterAtlas";

/**
 * Contact hero's zero-gravity letters (user decisions, 2026-12-14).
 *
 * Letters of the heading within a radius of the cursor lose their gravity: the cursor's movement pushes
 * them the way it is going (rising from below sends them up, sweeping down sends them down), they
 * tumble slowly, and a cursor resting over them lifts them gently. Letters outside the radius stay put.
 * A letter keeps floating for about a second after the cursor last touched it, then glides home. No
 * ring marks the radius (removed at the user's request). On touch screens a sideways drag across the
 * heading floats the letters (a vertical swipe still scrolls; a tap does nothing). The email below never floats.
 *
 * Speed: the technique of About's GravityHold. The letter atlas (letterAtlas.ts) is built while the
 * page is idle (or on the first pointer entry, if that comes first); while letters float the real heading is hidden (opacity only: screen readers, copying
 * and the line reveal are untouched) and every letter is drawn on one 2D canvas, letters at home copied
 * 1:1 onto whole device pixels so the hand-off is seamless. The canvas is 1x1 and no frame loop runs
 * while every letter is home. Off under reduced motion.
 */

interface Letter extends BaseLetter {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  spin: number;
  seed: number;
  state: "home" | "float" | "return";
  /** When the pointer last touched it. */
  touched: number;
  /** The glide home (a critically damped spring, solved exactly): the offset from home and the turn
   * when it started (A), the matching velocity terms (B = v0 + omega * A), and when it started. */
  fx: number;
  fy: number;
  fangle: number;
  bx: number;
  by: number;
  bangle: number;
  returnStart: number;
}

const SCOPE = "h1";
const MAX_RATIO = 2;
/** Radius of the field as a multiple of the heading's font size: about two letters wide. */
const RADIUS_PER_EM = 1.6;
/** How long a letter keeps floating after the pointer last touched it, and the glide home. */
const LINGER_MS = 1000;
const RETURN_MS = 2500; // slow glide home, user request (was 900ms, then 1.6s)
/** The spring's rate: about 99% of the way home by RETURN_MS (e^-6.6 is about 0.0014). */
const RETURN_OMEGA = 6.6 / (RETURN_MS / 1000);
/** Zero-g drag: speed kept per second (about 0.99 a frame at 60fps). Stronger float, user request. */
const DRAG_PER_S = 0.55;
/** How much of the pointer's velocity a letter right under it picks up per second, and the cap. */
const PUSH = 4.2;
const MAX_POINTER_SPEED = 1600;
/** A resting pointer's gentle lift (px/s per second) and the fastest a letter floats. */
const LIFT = 130;
const MAX_LETTER_SPEED = 950;

export function ZeroGravity() {
  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const canvas = canvasRef.current;
    const hero = layer?.parentElement;
    const heading = hero?.querySelector<HTMLElement>(SCOPE);
    if (!layer || !canvas || !hero || !heading) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const root = document.documentElement;

    let letters: Letter[] = [];
    let atlas: HTMLCanvasElement | null = null;
    let width = 0;
    let height = 0;
    let ratio = 1;
    let radius = 160;
    let frame = 0;
    let lastTime = 0;
    let active = false;
    let floating = -1;
    // The pointer, relative to the hero, its smoothed velocity (px/s), and whether it counts right now
    // (a mouse or pen over the hero, or a finger dragging on the heading).
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, t: 0, on: false, touch: false, id: -1, moved: false };

    const canStart = () =>
      root.getAttribute("data-reveal-ready") === "true" &&
      !root.hasAttribute("data-intro") &&
      !(document as Document & { activeViewTransition?: unknown }).activeViewTransition &&
      !heading.querySelector('.reveal-lw[data-line="out"]');

    const measureRadius = () => {
      radius = (parseFloat(getComputedStyle(heading).fontSize) || 100) * RADIUS_PER_EM;
    };
    measureRadius();

    const build = () => {
      ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
      const measured = measureLetters<Letter>(hero, SCOPE, context, ratio, (letter) => ({
        ...letter,
        x: letter.hx,
        y: letter.hy,
        angle: 0,
        vx: 0,
        vy: 0,
        spin: 0,
        seed: Math.random(),
        state: "home",
        touched: 0,
        fx: letter.hx,
        fy: letter.hy,
        fangle: 0,
        bx: 0,
        by: 0,
        bangle: 0,
        returnStart: 0,
      }));
      ({ letters, atlas, width, height } = measured);
      measureRadius();
    };

    const draw = () => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!atlas) return;
      for (const letter of letters) {
        const sprite = letter.sprite;
        if (letter.state === "home") {
          // Copied 1:1 onto whole device pixels: exactly where the real letter is.
          context.setTransform(1, 0, 0, 1, 0, 0);
          context.drawImage(atlas, sprite.sx, sprite.sy, sprite.sw, sprite.sh, letter.restX, letter.restY, sprite.sw, sprite.sh);
          continue;
        }
        const c = Math.cos(letter.angle) * ratio;
        const s = Math.sin(letter.angle) * ratio;
        context.setTransform(c, s, -s, c, letter.x * ratio, letter.y * ratio);
        context.drawImage(atlas, sprite.sx, sprite.sy, sprite.sw, sprite.sh, -sprite.dw / 2, -sprite.dh / 2, sprite.dw, sprite.dh);
      }
    };

    const setFloating = (count: number) => {
      if (count === floating) return;
      floating = count;
      layer.dataset.floating = String(count);
    };

    // Back to the real heading: the canvas shrinks to 1x1 and the loop stops.
    const end = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      active = false;
      hero.removeAttribute("data-zero-g");
      canvas.width = 1;
      canvas.height = 1;
      for (const letter of letters) {
        letter.state = "home";
        letter.x = letter.hx;
        letter.y = letter.hy;
        letter.angle = 0;
        letter.vx = letter.vy = letter.spin = 0;
      }
      setFloating(0);
    };

    // The atlas is built while the page is idle (baking the rough-edge filter into every letter takes
    // a long frame), so the first hover doesn't stutter; until the heading has revealed, it waits.
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 300));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    let prebuild = 0;
    let prebuildTimer = 0;
    const schedulePrebuild = () => {
      cancelIdle(prebuild);
      window.clearTimeout(prebuildTimer);
      prebuild = idle(() => {
        if (atlas || active) return;
        if (!canStart()) {
          prebuildTimer = window.setTimeout(schedulePrebuild, 500);
          return;
        }
        build();
      });
    };

    // The atlas is stale after a resize, a font load or a theme change (colours are baked in).
    const invalidate = () => {
      if (active) end();
      atlas = null;
      letters = [];
      measureRadius();
      schedulePrebuild();
    };

    const start = () => {
      if (!atlas) build();
      if (!atlas || !letters.length) return false;
      const box = hero.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(box.width * ratio));
      canvas.height = Math.max(1, Math.round(box.height * ratio));
      active = true;
      // Draw the letters at home first, then hide the real heading in the same frame: no flicker.
      draw();
      hero.setAttribute("data-zero-g", "active");
      lastTime = performance.now();
      frame = window.requestAnimationFrame(step);
      return true;
    };

    // Whether the pointer reaches any letter (at home or floating) right now.
    const reachesLetter = () => {
      if (!pointer.on) return false;
      if (!atlas) {
        const box = heading.getBoundingClientRect();
        const origin = hero.getBoundingClientRect();
        const x = pointer.x + origin.left;
        const y = pointer.y + origin.top;
        return x > box.left - radius && x < box.right + radius && y > box.top - radius && y < box.bottom + radius;
      }
      return letters.some((letter) => Math.hypot(letter.x - pointer.x, letter.y - pointer.y) < radius);
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const drag = Math.pow(DRAG_PER_S, dt);
      // The pointer's velocity fades once it stops moving.
      if (now - pointer.t > 40) {
        const fade = Math.exp(-12 * dt);
        pointer.vx *= fade;
        pointer.vy *= fade;
      }
      const speed = Math.hypot(pointer.vx, pointer.vy);
      const cap = speed > MAX_POINTER_SPEED ? MAX_POINTER_SPEED / speed : 1;
      const pvx = pointer.vx * cap;
      const pvy = pointer.vy * cap;
      // A finger only floats letters by moving; a resting mouse lifts them gently.
      const lift = pointer.touch ? 0 : LIFT;
      let count = 0;

      for (const letter of letters) {
        const d = pointer.on ? Math.hypot(letter.x - pointer.x, letter.y - pointer.y) : Infinity;
        if (d < radius && (!pointer.touch || pointer.moved)) {
          const f = Math.pow(1 - d / radius, 2);
          if (letter.state !== "float") {
            if (letter.state === "home") {
              letter.x = letter.hx;
              letter.y = letter.hy;
            }
            letter.state = "float";
          }
          letter.touched = now;
          letter.vx += pvx * PUSH * f * dt + Math.cos(letter.seed * Math.PI * 2) * lift * 0.4 * f * dt;
          letter.vy += pvy * PUSH * f * dt - lift * f * dt;
          // A slow tumble, faster when pushed harder; each letter turns its own way.
          letter.spin += (letter.seed - 0.5) * (2.4 + Math.min(speed, MAX_POINTER_SPEED) / 350) * f * dt * 2;
        }

        if (letter.state === "float") {
          const v = Math.hypot(letter.vx, letter.vy);
          if (v > MAX_LETTER_SPEED) {
            letter.vx *= MAX_LETTER_SPEED / v;
            letter.vy *= MAX_LETTER_SPEED / v;
          }
          letter.x += letter.vx * dt;
          letter.y += letter.vy * dt;
          letter.angle += letter.spin * dt;
          letter.vx *= drag;
          letter.vy *= drag;
          letter.spin *= drag;
          // Kept inside the hero with a soft bounce.
          const half = letter.width / 2;
          if (letter.x < half) {
            letter.x = half;
            letter.vx = Math.abs(letter.vx) * 0.5;
          } else if (letter.x > width - half) {
            letter.x = width - half;
            letter.vx = -Math.abs(letter.vx) * 0.5;
          }
          const halfHeight = letter.textHeight / 2;
          if (letter.y < halfHeight) {
            letter.y = halfHeight;
            letter.vy = Math.abs(letter.vy) * 0.5;
          } else if (letter.y > height - halfHeight) {
            letter.y = height - halfHeight;
            letter.vy = -Math.abs(letter.vy) * 0.5;
          }
          if (now - letter.touched > LINGER_MS) {
            letter.state = "return";
            letter.returnStart = now;
            // The pull home starts from the letter's own drift and spin (user request: no sudden stop
            // when the glide begins), and eases in without overshooting.
            letter.fx = letter.x - letter.hx;
            letter.fy = letter.y - letter.hy;
            // Unwind the shortest way round.
            letter.fangle = Math.atan2(Math.sin(letter.angle), Math.cos(letter.angle));
            letter.bx = letter.vx + RETURN_OMEGA * letter.fx;
            letter.by = letter.vy + RETURN_OMEGA * letter.fy;
            letter.bangle = letter.spin + RETURN_OMEGA * letter.fangle;
          }
        } else if (letter.state === "return") {
          // x(t) = home + (A + B t) e^(-wt): position and velocity stay continuous throughout.
          const t = (now - letter.returnStart) / 1000;
          const decay = Math.exp(-RETURN_OMEGA * t);
          const offX = (letter.fx + letter.bx * t) * decay;
          const offY = (letter.fy + letter.by * t) * decay;
          const turn = (letter.fangle + letter.bangle * t) * decay;
          letter.x = letter.hx + offX;
          letter.y = letter.hy + offY;
          letter.angle = turn;
          // Its current velocity, so a letter touched again mid-glide carries on from it.
          letter.vx = (letter.bx - RETURN_OMEGA * (letter.fx + letter.bx * t)) * decay;
          letter.vy = (letter.by - RETURN_OMEGA * (letter.fy + letter.by * t)) * decay;
          letter.spin = (letter.bangle - RETURN_OMEGA * (letter.fangle + letter.bangle * t)) * decay;
          // Home once it is within a fraction of a pixel and all but still: the last step is invisible.
          const settled =
            Math.hypot(offX, offY) < 0.25 &&
            Math.hypot(letter.vx, letter.vy) < 6 &&
            Math.abs(turn) < 0.002 &&
            Math.abs(letter.spin) < 0.02;
          if (settled || t * 1000 > RETURN_MS * 2.5) {
            letter.state = "home";
            letter.x = letter.hx;
            letter.y = letter.hy;
            letter.angle = 0;
            letter.vx = letter.vy = letter.spin = 0;
          }
        }
        if (letter.state !== "home") count += 1;
      }

      setFloating(count);
      if (count === 0 && !reachesLetter()) {
        end();
        return;
      }
      draw();
      frame = window.requestAnimationFrame(step);
    };

    const track = (event: PointerEvent) => {
      const box = hero.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const now = performance.now();
      if (pointer.on && pointer.t) {
        const dt = Math.max(8, now - pointer.t) / 1000;
        // Smoothed, so one jumpy event doesn't fling a letter.
        pointer.vx = pointer.vx * 0.5 + ((x - pointer.x) / dt) * 0.5;
        pointer.vy = pointer.vy * 0.5 + ((y - pointer.y) / dt) * 0.5;
        if (Math.hypot(x - pointer.x, y - pointer.y) > 0) pointer.moved = true;
      } else {
        pointer.vx = pointer.vy = 0;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
      pointer.on = true;
      if (!active && reachesLetter() && canStart()) start();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        if (event.pointerId !== pointer.id) return;
      } else {
        pointer.touch = false;
      }
      track(event);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !event.isPrimary) return;
      if (!(event.target as Element | null)?.closest(SCOPE)) return;
      pointer.id = event.pointerId;
      pointer.touch = true;
      pointer.moved = false;
      pointer.on = false;
      track(event);
    };
    const leave = () => {
      pointer.on = false;
      pointer.id = -1;
      pointer.moved = false;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch" && event.pointerId === pointer.id) leave();
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== "touch") leave();
    };

    hero.addEventListener("pointermove", onPointerMove, { passive: true });
    hero.addEventListener("pointerdown", onPointerDown, { passive: true });
    hero.addEventListener("pointerup", onPointerUp, { passive: true });
    hero.addEventListener("pointercancel", onPointerUp, { passive: true });
    hero.addEventListener("pointerleave", onPointerLeave, { passive: true });

    const resize = new ResizeObserver(invalidate);
    resize.observe(hero);
    const themeObserver = new MutationObserver(invalidate);
    themeObserver.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    void document.fonts?.ready.then(invalidate);
    layer.dataset.ready = "true";
    setFloating(0);
    schedulePrebuild();

    return () => {
      cancelIdle(prebuild);
      window.clearTimeout(prebuildTimer);
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      themeObserver.disconnect();
      hero.removeAttribute("data-zero-g");
      hero.removeEventListener("pointermove", onPointerMove);
      hero.removeEventListener("pointerdown", onPointerDown);
      hero.removeEventListener("pointerup", onPointerUp);
      hero.removeEventListener("pointercancel", onPointerUp);
      hero.removeEventListener("pointerleave", onPointerLeave);
      delete layer.dataset.ready;
    };
  }, []);

  return (
    <div ref={layerRef} className="zero-g-layer" aria-hidden="true" data-line-reveal="off">
      <canvas ref={canvasRef} className="zero-g-canvas" width={1} height={1} />
    </div>
  );
}
