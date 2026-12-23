"use client";

import { useEffect, useRef } from "react";
import { LiquidCanvas, cssColorToRgb } from "@/components/liquid/LiquidCanvas";
import { startLiquidBlob } from "@/components/liquid/liquidBlob";
import { drawGlyphs } from "@/components/liquid/themeNegative";

interface LiquidTitleProps {
  /** Approved image the liquid blob shows; the heading and its line are redrawn over it inside the blob. */
  textureSrc: string;
}

/** Reveal settle time: the heading's slowest word transition (lineReveal: 500ms plus stagger). */
const SETTLE_MS = 1300;

/**
 * Projects hero: a blob of liquid follows the pointer over the heading (shared physics: liquidBlob).
 * Inside it the hero background image shows, with the heading and the line under it redrawn in place
 * (dark on light, light on dark). On load one drop falls into the title; on phones it drifts over the
 * title and a tap pulls it to the finger. Drawn by the shared WebGL liquid (LiquidCanvas). Skipped under
 * reduced motion and where WebGL2 is missing: the heading then shows exactly as before.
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
  let settleTimer = 0;
  let textureReady = false;
  const disposers: (() => void)[] = [];

  // ── Ink colour follows the theme ──
  const updateInk = () => liquid.setInk(cssColorToRgb(getComputedStyle(title).color));
  updateInk();
  const themeObserver = new MutationObserver(updateInk);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  disposers.push(() => themeObserver.disconnect());

  const blob = startLiquidBlob({
    host,
    hero,
    liquid,
    radius: (width, height) => Math.min(170, Math.max(60, Math.min(width, height) * 0.14)),
    restBox: () => {
      const hostRect = host.getBoundingClientRect();
      const rect = title.getBoundingClientRect();
      return { x: rect.left - hostRect.left, y: rect.top - hostRect.top, width: rect.width, height: rect.height };
    },
    entrance: "drop",
    idle: "rest",
    onResize: () => {
      if (textureReady) scheduleTexture(150);
    },
  });

  // ── The texture: the background image filling the whole hero, with the heading and the line under
  // it redrawn where they sit, so the blob is a window onto the image with the words in it ──
  const description = hero.querySelector<HTMLElement>("[data-liquid-text]");
  const texts = description ? [title, description] : [title];
  const image = new Image();
  image.decoding = "async";
  image.src = `/_next/image?url=${encodeURIComponent(textureSrc)}&w=1920&q=75`;
  let imageReady = false;
  let disposed = false;

  /**
   * Settled: the heading has revealed and nothing is mid-slide. The description may still be waiting to
   * reveal (it can sit below the reveal line); its glyphs are placed from layout either way (wordShift).
   */
  function textSettled() {
    return (
      !title.querySelector('.reveal-lw[data-line="out"]') && texts.every((element) => element.getAnimations({ subtree: true }).length === 0)
    );
  }

  function buildTexture() {
    if (!imageReady || !textSettled()) return false;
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
    lettersContext.fillStyle = "#fff";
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
      else blob.begin();
    }, delay);
  }
  // Decoded ahead, off the main thread, so drawing it never stalls a frame.
  image
    .decode()
    .then(() => {
      imageReady = true;
      if (!disposed) scheduleTexture(0);
    })
    .catch(() => {});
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

  return () => {
    disposed = true;
    blob.destroy();
    disposers.forEach((dispose) => dispose());
    liquid.destroy();
    canvas.remove();
    delete host.dataset.textureBuilt;
  };
}
