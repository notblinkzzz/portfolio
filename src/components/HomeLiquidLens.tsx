"use client";

import { useEffect, useRef } from "react";
import { drawPortraitPlacement } from "@/components/FlashlightPortrait";
import { LiquidCanvas } from "@/components/liquid/LiquidCanvas";
import { startLiquidBlob } from "@/components/liquid/liquidBlob";
import { backdropMatte } from "@/components/liquid/portraitMatte";
import { drawOppositeTheme, oppositeColourMapper } from "@/components/liquid/themeNegative";

/** The hero's texts and links whose boxes the lens outlines: each name line, the kicker, the pitch, the
 * two buttons, every social link and the email button, and the scroll cue. */
const HERO_OUTLINES =
  ".hero-kicker p, .hero-name > span, .hero-intro > p, .button-row > a, .hero-social a, .hero-social button, .scroll-cue";

/** Reveal settle time: the slowest word transition (lineReveal: 500ms plus stagger). */
const SETTLE_MS = 1300;

/** The lens's radius for the hero's size: 9% of its short side, 80–130px. */
const lensRadius = (width: number, height: number) => Math.min(130, Math.max(80, Math.min(width, height) * 0.09));

/**
 * Home hero: a blob of liquid wanders slowly over the hero text on its own (shared physics: liquidBlob,
 * "drift"; it ignores the cursor and taps, by user decision 2026-12-13). Inside it the hero shows in the
 * opposite theme (light mode on the dark page, dark mode on the light one). The opposite-theme picture
 * is painted once into a texture (rebuilt on resize, theme change and settled reveals), so each frame
 * only moves the drops. Skipped
 * under reduced motion and where WebGL2 is missing.
 */
interface HomeLiquidLensProps {
  /** The person's outline in the portrait (same framing; only its transparency is used): the exact cut-out. */
  cutoutSrc?: string;
}

export function HomeLiquidLens({ cutoutSrc }: HomeLiquidLensProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const hero = host?.parentElement;
    const name = hero?.querySelector<HTMLElement>(".hero-name");
    if (!host || !hero || !name) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let teardown: (() => void) | null = null;
    const setup = () => {
      teardown?.();
      teardown = reduceMotion.matches ? null : start(host, hero, name, cutoutSrc);
    };
    setup();
    reduceMotion.addEventListener("change", setup);
    return () => {
      reduceMotion.removeEventListener("change", setup);
      teardown?.();
    };
  }, [cutoutSrc]);

  return <div ref={hostRef} className="liquid-lens" aria-hidden="true" />;
}

function start(host: HTMLDivElement, hero: HTMLElement, name: HTMLElement, cutoutSrc?: string) {
  const canvas = document.createElement("canvas");
  host.appendChild(canvas);
  const liquid = LiquidCanvas.create(canvas);
  if (!liquid) {
    canvas.remove();
    return null;
  }
  liquid.setRefraction(3);
  const copy = hero.querySelector<HTMLElement>(".hero-copy");
  host.dataset.motion = "drift";
  let settleTimer = 0;
  let textureReady = false;
  const disposers: (() => void)[] = [];

  // The supplied cut-out: already web-sized, so it skips the image optimizer. The first texture waits for it
  // (a small file). Without one, or if it fails, the wall is found automatically (portraitMatte), which is slow.
  let cutout: HTMLImageElement | null = null;
  let cutoutPending = Boolean(cutoutSrc);
  if (cutoutSrc) {
    const image = new Image();
    image.src = cutoutSrc;
    // Decoded ahead, off the main thread, so drawing it never stalls a frame.
    image
      .decode()
      .then(() => {
        cutout = image;
      })
      .catch(() => {})
      .finally(() => {
        cutoutPending = false;
      });
  }

  const blob = startLiquidBlob({
    host,
    hero,
    liquid,
    radius: lensRadius,
    // The hero text block (name, intro, links). Its top-left is the start of the name, where the blob first
    // appears; the right side is pulled in by the blob's size so it never wanders onto the portrait.
    restBox: () => {
      const hostRect = host.getBoundingClientRect();
      const rect = (copy ?? name).getBoundingClientRect();
      const radius = lensRadius(hostRect.width, hostRect.height);
      return {
        x: rect.left - hostRect.left,
        y: rect.top - hostRect.top,
        width: Math.max(1, rect.width - radius * 1.2),
        height: Math.max(1, rect.height - radius * 0.6),
      };
    },
    entrance: "grow",
    idle: "rest",
    follow: "drift",
    onResize: () => {
      if (textureReady) scheduleTexture(150);
    },
  });

  /** Settled: the name has revealed and no word in the hero is mid-slide. */
  function settled() {
    if (name.querySelector('.reveal-lw[data-line="out"]')) return false;
    return !hero.getAnimations({ subtree: true }).some((animation) => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      return target instanceof Element && target.classList.contains("reveal-lw");
    });
  }

  function buildTexture() {
    if (cutoutPending || !settled()) return false;
    const rect = host.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(rect.width, rect.height, 1));
    const bitmap = document.createElement("canvas");
    bitmap.width = Math.max(1, Math.round(rect.width * scale));
    bitmap.height = Math.max(1, Math.round(rect.height * scale));
    const context = bitmap.getContext("2d");
    if (!context) return false;
    context.scale(scale, scale);
    // Every text block and link in the hero shows its box inside the lens (user request, 2026-12-14).
    drawOppositeTheme(context, hero, rect, ".liquid-lens, .portrait-frame", HERO_OUTLINES);

    // The portrait: the person in colour at the grey photo's brightness (colour only, no darker), and the
    // studio wall behind them cut out crisply in the lens's plain page colour (white on the dark page,
    // black on the light one).
    const frame = hero.querySelector<HTMLElement>(".portrait-frame");
    const colour = frame?.querySelector<HTMLCanvasElement>(".portrait-colour");
    const grey = frame?.querySelector<HTMLCanvasElement>(".portrait-grey");
    if (frame && colour && grey && colour.width > 1) {
      const box = frame.getBoundingClientRect();
      const radius = parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0;
      const canvasBox = colour.getBoundingClientRect();
      const left = canvasBox.left - rect.left;
      const top = canvasBox.top - rect.top;
      const filters = "filter" in CanvasRenderingContext2D.prototype;

      const person = document.createElement("canvas");
      person.width = colour.width;
      person.height = colour.height;
      const personContext = person.getContext("2d");
      if (personContext) {
        if (filters) personContext.filter = getComputedStyle(grey).filter || "none";
        personContext.drawImage(grey, 0, 0);
        personContext.globalCompositeOperation = "color";
        if (filters) personContext.filter = getComputedStyle(colour).filter || "none";
        personContext.drawImage(colour, 0, 0);
        personContext.filter = "none";
        personContext.globalCompositeOperation = "source-over";
        const wall = document.createElement("canvas");
        wall.width = person.width;
        wall.height = person.height;
        const wallContext = wall.getContext("2d");
        if (wallContext) {
          wallContext.fillStyle = oppositeColourMapper().page;
          if (cutout) {
            // Exact: the wall is everything outside the supplied cut-out, placed like the photo.
            wallContext.fillRect(0, 0, wall.width, wall.height);
            wallContext.globalCompositeOperation = "destination-out";
            wallContext.setTransform(wall.width / canvasBox.width, 0, 0, wall.height / canvasBox.height, 0, 0);
            drawPortraitPlacement(wallContext, cutout, canvasBox.width, canvasBox.height);
            personContext.drawImage(wall, 0, 0);
            host.dataset.cutout = "supplied";
          } else {
            const matte = backdropMatte(colour);
            if (matte) {
              wallContext.imageSmoothingEnabled = false;
              wallContext.drawImage(matte, 0, 0, wall.width, wall.height);
              wallContext.globalCompositeOperation = "source-in";
              wallContext.fillRect(0, 0, wall.width, wall.height);
              personContext.drawImage(wall, 0, 0);
              host.dataset.cutout = "auto";
            }
          }
        }
        context.save();
        context.beginPath();
        context.roundRect(box.left - rect.left, box.top - rect.top, box.width, box.height, radius);
        context.clip();
        context.drawImage(person, left, top, canvasBox.width, canvasBox.height);
        context.restore();
      }
    }
    liquid!.setTexture(bitmap, { x: 0, y: 0, width: rect.width, height: rect.height });
    host.dataset.textureBuilt = String(Date.now());
    textureReady = true;
    return true;
  }

  function scheduleTexture(delay = SETTLE_MS) {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      if (!buildTexture()) scheduleTexture(300);
      else blob.begin();
    }, delay);
  }
  void document.fonts.ready.then(() => scheduleTexture());

  // Rebuild when the theme flips, the reveal settles, or the portrait is (re)painted.
  const themeObserver = new MutationObserver(() => scheduleTexture(60));
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const revealObserver = new MutationObserver(() => {
    if (settled()) scheduleTexture();
  });
  revealObserver.observe(hero, { subtree: true, attributes: true, attributeFilter: ["data-line", "data-painted"] });
  const onTransitionEnd = (event: TransitionEvent) => {
    if (event.target instanceof Element && event.target.classList.contains("reveal-lw")) scheduleTexture(120);
  };
  hero.addEventListener("transitionend", onTransitionEnd);
  disposers.push(
    () => themeObserver.disconnect(),
    () => revealObserver.disconnect(),
    () => window.clearTimeout(settleTimer),
    () => hero.removeEventListener("transitionend", onTransitionEnd),
  );

  return () => {
    blob.destroy();
    disposers.forEach((dispose) => dispose());
    liquid.destroy();
    canvas.remove();
    delete host.dataset.textureBuilt;
    delete host.dataset.cutout;
    delete host.dataset.motion;
  };
}
