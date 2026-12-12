"use client";

import { useEffect, useRef } from "react";
import { LiquidCanvas, cssColorToRgb } from "@/components/liquid/LiquidCanvas";

interface LiquidTitleProps {
  /** Approved image the liquid blob shows; the heading and its line are redrawn over it inside the blob. */
  textureSrc: string;
}

/** Tail drops that trail the lead blob, and wobble drops that keep its outline moving. */
const TAIL = [0.8, 0.68, 0.58, 0.5, 0.42, 0.35];
const WOBBLE = 4;
const BALLS = 1 + TAIL.length + WOBBLE;
/** Lead spring (per second): a little under critical damping, so it overshoots like thick paint. */
const SPRING = 90;
const DAMPING = 15;
/** Reveal settle time: the heading's slowest word transition (lineReveal: 500ms plus stagger). */
const SETTLE_MS = 1300;
/** A tap on phones pulls the blob there for this long before it drifts again. */
const TAP_HOLD_MS = 2600;

/**
 * Projects hero: a blob of ink follows the pointer over the heading, trailing smaller drops that merge
 * and split. Inside it the hero background image shows, with the heading and the line under it redrawn
 * in place (dark on light, light on dark). On load one drop
 * falls into the title; on phones it drifts over the title and a tap pulls it to the finger.
 * Drawn by the shared WebGL liquid (LiquidCanvas). Skipped under reduced motion and where WebGL2 is
 * missing: the heading then shows exactly as before.
 */
export function LiquidTitle({ textureSrc }: LiquidTitleProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const hero = host?.parentElement;
    const title = hero?.querySelector("h1");
    if (!host || !hero || !title) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let teardown: (() => void) | null = null;
    const setup = () => {
      teardown?.();
      teardown = reduceMotion.matches ? null : start(host, hero, title, textureSrc);
    };
    setup();
    reduceMotion.addEventListener("change", setup);
    return () => {
      reduceMotion.removeEventListener("change", setup);
      teardown?.();
    };
  }, [textureSrc]);

  return <div ref={hostRef} className="liquid-title" aria-hidden="true" />;
}

/** Sets the liquid up in `host` (a fresh canvas each time); returns its teardown. */
function start(host: HTMLDivElement, hero: HTMLElement, title: HTMLElement, textureSrc: string) {
  const canvas = document.createElement("canvas");
  host.appendChild(canvas);
  const liquid = LiquidCanvas.create(canvas);
  if (!liquid) {
    canvas.remove();
    return null;
  }
  liquid.setRefraction(7);

  let width = 1;
  let height = 1;
  let radius = 100;
  const balls = new Float32Array(BALLS * 3);
  const lead = { x: 0, y: 0, vx: 0, vy: 0 };
  const tail = TAIL.map(() => ({ x: 0, y: 0 }));
  let presence = 0;
  let phase: "waiting" | "live" = "waiting";
  let pointer: { x: number; y: number } | null = null;
  let tap: { x: number; y: number; until: number } | null = null;
  let frame = 0;
  let lastTime = 0;
  let visible = false;
  let settleTimer = 0;
  let textureReady = false;
  const disposers: (() => void)[] = [];

  // ── Ink colour follows the theme ──
  const updateInk = () => liquid.setInk(cssColorToRgb(getComputedStyle(title).color));
  updateInk();
  const themeObserver = new MutationObserver(updateInk);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  disposers.push(() => themeObserver.disconnect());

  // ── The texture: the background image filling the whole hero, with the heading and the line under
  // it redrawn where they sit, so the blob is a window onto the image with the words in it ──
  const description = hero.querySelector<HTMLElement>("[data-liquid-text]");
  const texts = description ? [title, description] : [title];
  const image = new Image();
  image.decoding = "async";
  image.src = `/_next/image?url=${encodeURIComponent(textureSrc)}&w=1920&q=75`;

  /**
   * Settled: the heading has revealed and nothing is mid-slide. The description may still be waiting to
   * reveal (it can sit below the reveal line); its glyphs are placed from layout either way (wordShift).
   */
  function textSettled() {
    return (
      !title.querySelector('.reveal-lw[data-line="out"]') && texts.every((element) => element.getAnimations({ subtree: true }).length === 0)
    );
  }

  /** A word's current reveal offset (px), so glyphs are placed where the layout puts them. */
  function wordShift(node: Node) {
    const word = node.parentElement?.closest<HTMLElement>(".reveal-lw");
    if (!word) return { x: 0, y: 0 };
    const value = getComputedStyle(word).translate;
    if (!value || value === "none") return { x: 0, y: 0 };
    const [x = 0, y = 0] = value.split(" ").map((part) => parseFloat(part) || 0);
    return { x, y };
  }

  /** Draws `element`'s glyphs into `context` (white), positioned relative to `origin`. */
  function drawGlyphs(context: CanvasRenderingContext2D, element: HTMLElement, origin: DOMRect) {
    const style = getComputedStyle(element);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.textBaseline = "alphabetic";
    context.fillStyle = "#fff";
    const ascent = context.measureText("H").fontBoundingBoxAscent;
    const upper = style.textTransform === "uppercase";
    const range = document.createRange();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const shift = wordShift(node);
      const text = node.data;
      for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        if (!char.trim()) continue;
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const box = range.getClientRects()[0];
        if (!box) continue;
        context.fillText(upper ? char.toUpperCase() : char, box.left - shift.x - origin.left, box.top - shift.y - origin.top + ascent);
      }
    }
  }

  function buildTexture() {
    if (!image.complete || !image.naturalWidth || !textSettled()) return false;
    const rect = host.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(rect.width, rect.height, 1));
    const width = Math.max(1, Math.round(rect.width * scale));
    const height = Math.max(1, Math.round(rect.height * scale));
    const bitmap = document.createElement("canvas");
    bitmap.width = width;
    bitmap.height = height;
    const letters = document.createElement("canvas");
    letters.width = width;
    letters.height = height;
    const context = bitmap.getContext("2d");
    const lettersContext = letters.getContext("2d");
    if (!context || !lettersContext) return false;
    const cover = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * cover;
    const drawHeight = image.naturalHeight * cover;
    const placeImage = (target: CanvasRenderingContext2D) =>
      target.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    placeImage(context);

    // The words: dark where the image is light and light where it is dark (its inverted greyscale,
    // pushed to contrast), so they read everywhere in the blob. Without canvas filters: dark ink.
    lettersContext.scale(scale, scale);
    texts.forEach((element) => drawGlyphs(lettersContext, element, rect));
    lettersContext.setTransform(1, 0, 0, 1, 0, 0);
    lettersContext.globalCompositeOperation = "source-in";
    if ("filter" in CanvasRenderingContext2D.prototype) {
      lettersContext.filter = "grayscale(1) invert(1) contrast(2.4)";
      placeImage(lettersContext);
      lettersContext.filter = "none";
    } else {
      lettersContext.fillStyle = "#0b0b0b";
      lettersContext.fillRect(0, 0, width, height);
    }
    context.drawImage(letters, 0, 0);
    liquid!.setTexture(bitmap, { x: 0, y: 0, width: rect.width, height: rect.height });
    host.dataset.textureBuilt = String(Date.now());
    textureReady = true;
    return true;
  }

  /** Re-measures once the words have stopped moving (their reveal replays as they scroll in and out). */
  function scheduleTexture(delay = SETTLE_MS) {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      if (!buildTexture()) scheduleTexture(300);
      else if (phase === "waiting") begin();
    }, delay);
  }
  image.addEventListener("load", () => scheduleTexture(0), { once: true });
  void document.fonts.ready.then(() => scheduleTexture());
  const revealObserver = new MutationObserver(() => {
    if (textSettled()) scheduleTexture();
  });
  texts.forEach((element) => revealObserver.observe(element, { subtree: true, attributes: true, attributeFilter: ["data-line"] }));
  // When the last word finishes sliding in, capture the final layout.
  const onTransitionEnd = () => scheduleTexture(120);
  hero.addEventListener("transitionend", onTransitionEnd);
  disposers.push(
    () => revealObserver.disconnect(),
    () => window.clearTimeout(settleTimer),
    () => hero.removeEventListener("transitionend", onTransitionEnd),
  );

  // ── Size ──
  function resize() {
    const rect = host.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    radius = Math.min(170, Math.max(60, Math.min(width, height) * 0.14));
    liquid!.setSize(width, height);
    if (textureReady) scheduleTexture(150);
  }
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  disposers.push(() => resizeObserver.disconnect());

  // ── Where the blob rests and drifts: over the heading ──
  function titleBox() {
    const hostRect = host.getBoundingClientRect();
    const rect = title.getBoundingClientRect();
    return { x: rect.left - hostRect.left, y: rect.top - hostRect.top, width: rect.width, height: rect.height };
  }

  /** The entrance: a drop falls from above the screen into the title, then the blob goes live. */
  function begin() {
    const box = titleBox();
    const x = box.x + box.width * 0.42;
    lead.x = x;
    lead.y = -radius * 2.5;
    lead.vx = 0;
    lead.vy = 900;
    tail.forEach((drop) => {
      drop.x = x;
      drop.y = lead.y;
    });
    phase = "live";
    host.dataset.ready = "true";
    run();
  }

  function target(time: number) {
    const box = titleBox();
    if (pointer) return pointer;
    if (tap && time < tap.until) return tap;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (fine) return { x: box.x + box.width * 0.42, y: box.y + box.height * 0.42 };
    // Phones and tablets: a slow loop over the heading.
    const t = time / 1000;
    return {
      x: box.x + box.width * (0.45 + 0.32 * Math.sin(t * 0.27)),
      y: box.y + box.height * (0.45 + 0.3 * Math.sin(t * 0.37 + 1.2)),
    };
  }

  function step(time: number) {
    const dt = Math.min(1 / 30, lastTime ? (time - lastTime) / 1000 : 1 / 60);
    lastTime = time;
    const goal = target(time);
    lead.vx += (SPRING * (goal.x - lead.x) - DAMPING * lead.vx) * dt;
    lead.vy += (SPRING * (goal.y - lead.y) - DAMPING * lead.vy) * dt;
    lead.x += lead.vx * dt;
    lead.y += lead.vy * dt;
    let previous = lead as { x: number; y: number };
    tail.forEach((drop, index) => {
      const follow = 1 - Math.exp(-dt * (17 - index * 1.8));
      drop.x += (previous.x - drop.x) * follow;
      drop.y += (previous.y - drop.y) * follow;
      previous = drop;
    });
    presence += (1 - presence) * (1 - Math.exp(-dt * 4));

    const r = radius * presence;
    let i = 0;
    const put = (x: number, y: number, size: number) => {
      balls[i * 3] = x;
      balls[i * 3 + 1] = y;
      balls[i * 3 + 2] = size;
      i += 1;
    };
    put(lead.x, lead.y, r);
    tail.forEach((drop, index) => put(drop.x, drop.y, r * TAIL[index]));
    // Wobble drops orbit at the edge at different speeds and swell in turn, pushing lobes out of
    // the outline so it never sits still or reads as a circle.
    for (let w = 0; w < WOBBLE; w += 1) {
      const angle = time * 0.0009 * (1 + w * 0.45) * (w % 2 ? -1 : 1) + w * 1.7;
      const distance = r * (0.62 + 0.14 * Math.sin(time * 0.0013 + w * 1.9));
      const size = r * (0.46 + 0.1 * Math.sin(time * 0.0021 + w * 2.4));
      put(lead.x + Math.cos(angle) * distance, lead.y + Math.sin(angle) * distance, size);
    }
    liquid!.draw(balls, i, time);
  }

  function loop(time: number) {
    frame = 0;
    if (liquid!.isLost) return stop();
    step(time);
    frame = window.requestAnimationFrame(loop);
  }

  function run() {
    if (frame || phase !== "live" || !visible || document.hidden) return;
    lastTime = 0;
    liquid!.resetClock();
    frame = window.requestAnimationFrame(loop);
  }

  function stop() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  }

  // Runs only while the hero is on screen and the tab is visible.
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) run();
    else stop();
  });
  viewObserver.observe(hero);
  const onVisibility = () => (document.hidden ? stop() : run());
  document.addEventListener("visibilitychange", onVisibility);
  disposers.push(() => viewObserver.disconnect(), () => document.removeEventListener("visibilitychange", onVisibility));

  // ── Pointer: the mouse leads the blob; on touch a tap pulls it there ──
  function local(event: PointerEvent) {
    const rect = host.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === "mouse" || event.pointerType === "pen") pointer = local(event);
  };
  const onLeave = () => {
    pointer = null;
  };
  const onDown = (event: PointerEvent) => {
    if (event.pointerType === "touch") tap = { ...local(event), until: performance.now() + TAP_HOLD_MS };
  };
  hero.addEventListener("pointermove", onMove, { passive: true });
  hero.addEventListener("pointerleave", onLeave);
  hero.addEventListener("pointerdown", onDown, { passive: true });
  disposers.push(() => {
    hero.removeEventListener("pointermove", onMove);
    hero.removeEventListener("pointerleave", onLeave);
    hero.removeEventListener("pointerdown", onDown);
  });

  return () => {
    stop();
    disposers.forEach((dispose) => dispose());
    liquid.destroy();
    canvas.remove();
    delete host.dataset.ready;
    delete host.dataset.textureBuilt;
  };
}
