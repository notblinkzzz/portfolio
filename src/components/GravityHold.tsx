"use client";

import { useEffect, useRef } from "react";
import { readCssMs } from "@/components/cssTime";
import { GooText } from "@/components/liquid/GooText";
import { cssColorToRgb } from "@/components/liquid/LiquidCanvas";

/**
 * About hero's press-and-hold "black hole" (user decisions, 2026-12-14).
 *
 * A click or tap does nothing. Press and hold anywhere in the hero (still, for HOLD_DELAY_MS) and the
 * letters break apart one by one and spiral into a slowly spinning ring around the press point (no mark
 * at its centre: the letters alone are the black hole). The ring tightens as the charge builds to 100%
 * over about 3.5s, rumbling from 35% and shaking hard by the end. Letting go throws the letters across
 * the hero (as hard as the charge); after about 2.5s they glide home. Pressing again before they're home
 * gathers them from wherever they are. A small tooltip ("Hold", then the charge, then "Release") is
 * always in view in the hero: it follows a mouse or pen, and otherwise rests in the hero's empty space.
 *
 * Speed: nothing is measured or drawn until a hold starts. While the effect runs, the real text is
 * hidden and the letters are drawn on one 2D canvas from a sprite atlas built on press (each distinct
 * letter drawn once, padded, clipped to its cell and with the text's own filter), so the DOM, the line
 * reveal, screen readers and copying are untouched. Letters at home are copied 1:1 at the real letters'
 * edges, so the hand-off to and from the real text is exact. The canvas is 1x1 between uses and the
 * frame loop only runs while the effect does. Off under reduced motion.
 */

interface Glyph {
  char: string;
  style: number;
  /** The letter's cell in the atlas (atlas pixels) and its drawn size (CSS pixels). */
  sprite: Sprite;
  /** Home: centre of the letter, relative to the hero. */
  hx: number;
  hy: number;
  width: number;
  /** Baseline offset from the centre, and the letter box's height (the font's ascent + descent). */
  base: number;
  textHeight: number;
  /** Where its atlas cell is copied 1:1 at home (device pixels): anchored on the real letter's edges. */
  restX: number;
  restY: number;
  /** With a filter: the band (CSS px from the letter box's top) the real text is drawn within. */
  clipTop: number;
  clipBottom: number;
  x: number;
  y: number;
  angle: number;
  scale: number;
  vx: number;
  vy: number;
  spin: number;
  /** Where the letter was when the return started. */
  fx: number;
  fy: number;
  fangle: number;
  fscale: number;
  seed: number;
  /** The orbit (set on press): where the letter starts (home, or wherever a scatter left it) in polar
   * coordinates around the press point, the turn to the
   * letter's slot in the ring, its own ring radius factor, when it peels off, and its size in the ring. */
  homeAngle: number;
  homeRadius: number;
  slotDelta: number;
  ringFactor: number;
  delay: number;
  targetScale: number;
  orbit: number;
  /** Turn and size when this charge began (not at rest if it began mid-scatter). */
  startAngle: number;
  startScale: number;
  /** Where it was drawn last frame, and its smoothed motion per frame: fast letters stretch like drops. */
  px: number;
  py: number;
  mx: number;
  my: number;
}

interface Style {
  font: string;
  color: string;
  /** The text's own CSS filter (the heading's rough edge on desktop), baked into its sprites. */
  filter: string;
  /** Room round each letter in its atlas cell (CSS px): heavy letters' ink overhangs their advance. */
  padX: number;
  padY: number;
}

interface Sprite {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
}

const ATLAS_WIDTH = 2048;
/** Empty pixels between atlas cells, so smoothing never picks up a neighbour's edge. */
const CELL_GUTTER = 2;

type Phase = "idle" | "charging" | "burst" | "returning";

const TEXT_SCOPE = "h1, .page-description, .page-intro-facts, .scroll-cue";
const TAP_CHARGE = 0.08;
const RETURN_MS = 700;
/** A press must last this long (without moving) before anything happens: a click changes nothing. */
const HOLD_DELAY_MS = 220;
const HOLD_SLOP_PX = 8;
const MAX_RATIO = 2;
/** Letter height in the ring, so the heading's giant letters join the stream at about body size. */
const RING_LETTER_PX = 26;
/** How much a letter stretches per CSS pixel moved in a frame, and the most it stretches. */
const STRETCH_PER_PX = 0.035;
const MAX_STRETCH = 1.9;

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function fontOf(styles: CSSStyleDeclaration) {
  return `${styles.fontStyle} ${styles.fontWeight} ${styles.fontSize} ${styles.fontFamily}`;
}

/** Every visible letter in the hero, with its home position and style. */
function measure(hero: HTMLElement, context: CanvasRenderingContext2D, ratio: number) {
  const origin = hero.getBoundingClientRect();
  const glyphs: Glyph[] = [];
  const styles: Style[] = [];
  const styleIndex = new Map<string, number>();
  const metrics = new Map<string, { ascent: number; descent: number }>();
  const range = document.createRange();

  hero.querySelectorAll<HTMLElement>(TEXT_SCOPE).forEach((scope) => {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const parent = node.parentElement;
      if (!parent || parent.closest(".visually-hidden, svg")) continue;
      const computed = getComputedStyle(parent);
      if (computed.visibility === "hidden") continue;
      const font = fontOf(computed);
      const filter = computed.filter && computed.filter !== "none" ? computed.filter : "none";
      const key = `${font}|${computed.color}|${filter}`;
      let style = styleIndex.get(key);
      if (style === undefined) {
        style = styles.length;
        const size = parseFloat(computed.fontSize) || 16;
        // Whole device pixels, so a letter copied home 1:1 lands where the real one is.
        const pad = (amount: number) => Math.round(Math.max(2, amount) * ratio) / ratio;
        styles.push({ font, color: computed.color, filter, padX: pad(size * 0.3), padY: pad(size * 0.2) });
        styleIndex.set(key, style);
      }
      let metric = metrics.get(font);
      if (!metric) {
        context.font = font;
        const m = context.measureText("Hg");
        metric = { ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent };
        metrics.set(font, metric);
      }
      const upper = computed.textTransform === "uppercase";
      // A filtered word (#text-rough in layout.tsx) is drawn only within its own box (measured in
      // Chrome: the comma's tail is cut exactly at the box's bottom). The heading's tight lines put a
      // comma's tail outside it, so the real text cuts it short; the sprites are cut to the same band.
      const filterBox = filter !== "none" ? parent.getBoundingClientRect() : null;
      const text = node.data;
      for (let i = 0; i < text.length; i += 1) {
        const raw = text[i];
        if (/\s/.test(raw)) continue;
        // Keep surrogate pairs together.
        const pair = raw >= "\ud800" && raw <= "\udbff" && i + 1 < text.length;
        range.setStart(node, i);
        range.setEnd(node, pair ? i + 2 : i + 1);
        const rect = range.getClientRects()[0];
        const char = pair ? text.slice(i, i + 2) : raw;
        if (pair) i += 1;
        if (!rect || rect.width === 0) continue;
        const hx = rect.left - origin.left + rect.width / 2;
        const hy = rect.top - origin.top + rect.height / 2;
        // Inline boxes are the font's ascent + descent tall, centred on the line: find the baseline.
        const base = (metric.ascent - metric.descent) / 2;
        glyphs.push({
          char: upper ? char.toUpperCase() : char,
          style,
          sprite: { sx: 0, sy: 0, sw: 0, sh: 0, dw: 0, dh: 0 },
          hx,
          hy,
          width: rect.width,
          base,
          textHeight: metric.ascent + metric.descent,
          restX: Math.round((rect.left - origin.left) * ratio) - Math.round(styles[style].padX * ratio),
          restY: Math.round((rect.top - origin.top) * ratio) - Math.round(styles[style].padY * ratio),
          clipTop: filterBox ? filterBox.top - rect.top : -Infinity,
          clipBottom: filterBox ? filterBox.bottom - rect.top : Infinity,
          x: hx,
          y: hy,
          angle: 0,
          scale: 1,
          vx: 0,
          vy: 0,
          spin: 0,
          fx: hx,
          fy: hy,
          fangle: 0,
          fscale: 1,
          seed: Math.random(),
          homeAngle: 0,
          homeRadius: 0,
          slotDelta: 0,
          ringFactor: 1,
          delay: 0,
          targetScale: 1,
          orbit: 0,
          startAngle: 0,
          startScale: 1,
          px: hx,
          py: hy,
          mx: 0,
          my: 0,
        });
      }
    }
  });
  range.detach();

  // Each distinct letter is drawn once into an atlas; frames then only copy sprites (cheap on phones,
  // where drawing ~500 letters as text every frame was not).
  const cells = new Map<string, Sprite>();
  const order: { key: string; glyph: Glyph; w: number; h: number }[] = [];
  const keyOf = (glyph: Glyph) =>
    `${glyph.style}|${glyph.char}|${glyph.width.toFixed(1)}|${glyph.clipTop.toFixed(0)}|${glyph.clipBottom.toFixed(0)}`;
  for (const glyph of glyphs) {
    const key = keyOf(glyph);
    if (cells.has(key)) continue;
    const { padX, padY } = styles[glyph.style];
    const w = Math.ceil((glyph.width + padX * 2) * ratio);
    const h = Math.ceil((glyph.textHeight + padY * 2) * ratio);
    cells.set(key, { sx: 0, sy: 0, sw: w, sh: h, dw: w / ratio, dh: h / ratio });
    order.push({ key, glyph, w, h });
  }
  const packWidth = Math.max(ATLAS_WIDTH, ...order.map((item) => item.w));
  let x = 0;
  let y = 0;
  let row = 0;
  for (const item of order) {
    if (x > 0 && x + item.w > packWidth) {
      x = 0;
      y += row + CELL_GUTTER;
      row = 0;
    }
    const cell = cells.get(item.key)!;
    cell.sx = x;
    cell.sy = y;
    x += item.w + CELL_GUTTER;
    row = Math.max(row, item.h);
  }
  const atlas = document.createElement("canvas");
  // Wide enough for the widest cell (a heading letter on a large screen can pass 2048 device pixels).
  atlas.width = packWidth;
  atlas.height = Math.max(1, y + row);
  const atlasContext = atlas.getContext("2d");
  if (atlasContext) {
    atlasContext.textBaseline = "alphabetic";
    for (const { key, glyph, w, h } of order) {
      const cell = cells.get(key)!;
      const style = styles[glyph.style];
      atlasContext.save();
      // Each letter stays inside its own cell: no ink (or filter displacement) spills into a neighbour.
      atlasContext.beginPath();
      atlasContext.rect(cell.sx, cell.sy, w, h);
      atlasContext.clip();
      if (Number.isFinite(glyph.clipTop)) {
        // The cell's top is the letter box's top minus padY (CSS px), at this ratio.
        const top = cell.sy + Math.max(0, (glyph.clipTop + style.padY) * ratio);
        const bottom = cell.sy + Math.min(h, (glyph.clipBottom + style.padY) * ratio);
        atlasContext.beginPath();
        atlasContext.rect(cell.sx, top, w, Math.max(0, bottom - top));
        atlasContext.clip();
      }
      atlasContext.setTransform(ratio, 0, 0, ratio, cell.sx, cell.sy);
      atlasContext.font = style.font;
      atlasContext.fillStyle = style.color;
      if (style.filter !== "none") atlasContext.filter = style.filter;
      // The cell is centred on the letter: its middle sits at the letter box's middle.
      atlasContext.fillText(glyph.char, style.padX, style.padY + glyph.textHeight / 2 + glyph.base);
      atlasContext.restore();
    }
  }
  for (const glyph of glyphs) glyph.sprite = cells.get(keyOf(glyph))!;
  return { glyphs, styles, atlas, width: origin.width, height: origin.height };
}

export function GravityHold() {
  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gooRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const canvas = canvasRef.current;
    const gooCanvas = gooRef.current;
    const tip = tipRef.current;
    const hero = layer?.parentElement;
    if (!layer || !canvas || !gooCanvas || !tip || !hero) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const root = document.documentElement;
    const rootStyles = getComputedStyle(root);
    const chargeMs = readCssMs(rootStyles, "--gravity-charge", 3500);
    const holdMs = readCssMs(rootStyles, "--gravity-return", 2500);

    let phase: Phase = "idle";
    let glyphs: Glyph[] = [];
    let atlas: HTMLCanvasElement | null = null;
    let width = 0;
    let height = 0;
    let ratio = 1;
    let frame = 0;
    let pointerId = -1;
    let centerX = 0;
    let centerY = 0;
    let maxDistance = 1;
    let chargeStart = 0;
    let charge = 0;
    let phaseStart = 0;
    let lastTime = 0;
    let hovering = false;
    let ringOuter = 1;
    let ringInner = 1;
    let tipLabel = "";
    // The liquid letters (GooText): set up while the page is idle, not on load or on the press.
    // Without WebGL2 (or after a lost context) the letters simply stay crisp.
    let gooText: GooText | null = null;
    let goo = 0;
    let gooAtRelease = 0;
    let ink: [number, number, number] = [1, 1, 1];
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 400));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const gooSetup = idle(() => {
      gooText = GooText.create(gooCanvas);
      if (!gooText) return;
      gooText.shrink();
      gooText.onLost = () => {
        gooText = null;
        delete layer.dataset.goo;
      };
    });
    let restX = 0;
    let restY = 0;

    const setTip = (label: string) => {
      if (label === tipLabel) return;
      tipLabel = label;
      tip.textContent = label;
    };
    const moveTip = (x: number, y: number) => {
      tip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    };

    // Resting spot: centred in the empty space above the heading, or the bottom right if there's none.
    const placeRest = () => {
      const box = hero.getBoundingClientRect();
      const heading = hero.querySelector("h1")?.getBoundingClientRect();
      const tipWidth = tip.offsetWidth || 60;
      if (heading && heading.top - box.top > 72) {
        restX = heading.left - box.left;
        restY = (heading.top - box.top) / 2 - 12;
      } else {
        restX = box.width - tipWidth - 24;
        restY = box.height - 64;
      }
      if (!hovering && phase === "idle") moveTip(restX, restY);
    };
    placeRest();
    layer.dataset.ready = "true";
    const resize = new ResizeObserver(() => {
      placeRest();
      if (phase !== "idle") end();
    });
    resize.observe(hero);

    // A new hold may start at rest or while the letters are still scattered or gliding home
    // (user request, 2026-12-14): it gathers them from wherever they are.
    const canStart = () =>
      phase !== "charging" &&
      root.getAttribute("data-reveal-ready") === "true" &&
      !root.hasAttribute("data-intro") &&
      !(document as Document & { activeViewTransition?: unknown }).activeViewTransition &&
      !hero.querySelector('.reveal-lw[data-line="out"]');

    const draw = () => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!atlas) return;
      for (const glyph of glyphs) {
        const sprite = glyph.sprite;
        // At home (the first frame of a hold, the last of the return), copied 1:1 onto whole device
        // pixels: no resampling, so the hand-off to and from the real text is sharp both ways.
        if (glyph.angle === 0 && glyph.scale === 1 && glyph.x === glyph.hx && glyph.y === glyph.hy) {
          context.setTransform(1, 0, 0, 1, 0, 0);
          context.drawImage(
            atlas,
            sprite.sx,
            sprite.sy,
            sprite.sw,
            sprite.sh,
            glyph.restX,
            glyph.restY,
            sprite.sw,
            sprite.sh,
          );
          glyph.px = glyph.x;
          glyph.py = glyph.y;
          glyph.mx = 0;
          glyph.my = 0;
          continue;
        }
        // Stretch along the motion like a drop (and thin across it), from the smoothed per-frame move.
        glyph.mx = glyph.mx * 0.6 + (glyph.x - glyph.px) * 0.4;
        glyph.my = glyph.my * 0.6 + (glyph.y - glyph.py) * 0.4;
        glyph.px = glyph.x;
        glyph.py = glyph.y;
        const moved = Math.hypot(glyph.mx, glyph.my);
        const k = glyph.scale * ratio;
        const ca = Math.cos(glyph.angle) * k;
        const sa = Math.sin(glyph.angle) * k;
        if (moved < 0.5) {
          context.setTransform(ca, sa, -sa, ca, glyph.x * ratio, glyph.y * ratio);
        } else {
          const along = Math.min(MAX_STRETCH, 1 + moved * STRETCH_PER_PX);
          const across = 1 / Math.sqrt(along);
          const c = glyph.mx / moved;
          const n = glyph.my / moved;
          // S = R(phi) diag(along, across) R(-phi), applied after the letter's own turn and size.
          const s11 = along * c * c + across * n * n;
          const s12 = (along - across) * c * n;
          const s22 = along * n * n + across * c * c;
          context.setTransform(s11 * ca + s12 * sa, s12 * ca + s22 * sa, -s11 * sa + s12 * ca, -s12 * sa + s22 * ca, glyph.x * ratio, glyph.y * ratio);
        }
        context.drawImage(atlas, sprite.sx, sprite.sy, sprite.sw, sprite.sh, -sprite.dw / 2, -sprite.dh / 2, sprite.dw, sprite.dh);
      }
    };

    const end = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      phase = "idle";
      goo = 0;
      delete layer.dataset.goo;
      gooText?.shrink();
      hero.removeAttribute("data-gravity");
      canvas.width = 1;
      canvas.height = 1;
      atlas = null;
      layer.dataset.phase = "idle";
      setTip("Hold");
      if (!hovering) moveTip(restX, restY);
    };

    const startReturn = (now: number) => {
      phase = "returning";
      phaseStart = now;
      layer.dataset.phase = "returning";
      for (const glyph of glyphs) {
        glyph.fx = glyph.x;
        glyph.fy = glyph.y;
        // Unwind the shortest way round.
        glyph.fangle = Math.atan2(Math.sin(glyph.angle), Math.cos(glyph.angle));
        glyph.fscale = glyph.scale;
      }
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (phase === "charging") {
        charge = Math.min(1, (now - chargeStart) / chargeMs);
        const full = charge >= 1;
        // The rumble starts at 35%, stays gentle through the middle and builds to a hard shake at full
        // (user requests, 2026-12-14: more rumble, but smooth, not fidgety around 65%).
        const shake = charge > 0.35 ? Math.pow((charge - 0.35) / 0.65, 2.4) : 0;
        const t = now / 1000;
        // The ring tightens as the charge builds, and breathes once full.
        const ring = (ringOuter + (ringInner - ringOuter) * easeOut(charge)) * (full ? 1 + 0.04 * Math.sin(t * 7) : 1);
        // Orbit speed rises with the charge; inner letters circle faster, as in a real orbit.
        const spin = (0.3 + 1.2 * charge) * dt; // about half the first speed (user request: slower spin)
        for (const glyph of glyphs) {
          const p = easeInOut(Math.min(1, Math.max(0, (charge * 1.6 - glyph.delay) / 0.85)));
          glyph.orbit += (spin / Math.pow(glyph.ringFactor, 1.5)) * p;
          const theta = glyph.homeAngle + glyph.slotDelta * p + glyph.orbit;
          const radius = glyph.homeRadius + (ring * glyph.ringFactor - glyph.homeRadius) * p;
          // A smooth sway on each letter's own rhythm (two sines a few times a second), not a new
          // random offset every frame, which read as jitter.
          const jitter = shake * (4 + 6 * glyph.seed);
          const phase = glyph.seed * 97;
          const swayX = Math.sin(t * (17 + 9 * glyph.seed) + phase) * 0.7 + Math.sin(t * 29 + phase * 1.7) * 0.3;
          const swayY = Math.cos(t * (19 + 8 * glyph.seed) + phase * 1.3) * 0.7 + Math.sin(t * 31 + phase * 0.6) * 0.3;
          glyph.x = centerX + Math.cos(theta) * radius + swayX * jitter;
          glyph.y = centerY + Math.sin(theta) * radius + swayY * jitter;
          // Turned along the orbit as it arrives.
          glyph.angle = glyph.startAngle + (theta + Math.PI / 2 - glyph.startAngle) * p + swayX * shake * 0.3;
          glyph.scale = glyph.startScale + (glyph.targetScale - glyph.startScale) * p;
        }
        // Gooier as the charge builds: readable at full.
        goo = smoothstep(0.15, 1, charge) * 0.8;
        setTip(full ? "Release" : `Hold ${Math.round(charge * 100)}%`);
        layer.dataset.phase = full ? "full" : "charging";
      } else if (phase === "burst") {
        // Thrown apart, the letters come out of the goo within about 0.4s (they still stretch as they fly).
        goo = gooAtRelease * Math.max(0, 1 - (now - phaseStart) / 400);
        const drag = Math.exp(-1.7 * dt);
        for (const glyph of glyphs) {
          glyph.x += glyph.vx * dt;
          glyph.y += glyph.vy * dt;
          glyph.vx *= drag;
          glyph.vy *= drag;
          glyph.angle += glyph.spin * dt;
          glyph.spin *= drag;
          glyph.scale += (1 - glyph.scale) * Math.min(1, dt * 6);
          const half = glyph.width / 2;
          if (glyph.x < half) {
            glyph.x = half;
            glyph.vx = Math.abs(glyph.vx) * 0.6;
          } else if (glyph.x > width - half) {
            glyph.x = width - half;
            glyph.vx = -Math.abs(glyph.vx) * 0.6;
          }
          if (glyph.y < 12) {
            glyph.y = 12;
            glyph.vy = Math.abs(glyph.vy) * 0.6;
          } else if (glyph.y > height - 12) {
            glyph.y = height - 12;
            glyph.vy = -Math.abs(glyph.vy) * 0.6;
          }
        }
        if (now - phaseStart >= holdMs) startReturn(now);
      } else if (phase === "returning") {
        const t = Math.min(1, (now - phaseStart) / RETURN_MS);
        const e = easeOut(t);
        // The last stretch lands exactly home, so those frames are drawn pixel-exact too.
        const landed = t >= 0.9;
        // Home as soft blobs that sharpen as they land: no goo at all for the final frames.
        goo = 0.6 * smoothstep(0, 0.2, t) * (1 - smoothstep(0.55, 0.88, t));
        for (const glyph of glyphs) {
          glyph.x = landed ? glyph.hx : glyph.fx + (glyph.hx - glyph.fx) * e;
          glyph.y = landed ? glyph.hy : glyph.fy + (glyph.hy - glyph.fy) * e;
          glyph.angle = landed ? 0 : glyph.fangle * (1 - e);
          glyph.scale = landed ? 1 : glyph.fscale + (1 - glyph.fscale) * e;
        }
        if (t >= 1) {
          end();
          return;
        }
      }
      draw();
      if (gooText && goo > 0.002) {
        gooText.draw(canvas, 0.8 + 1.6 * goo, { goo, time: now / 1000, ink });
        if (!layer.dataset.goo) layer.dataset.goo = "on";
      } else if (layer.dataset.goo) {
        delete layer.dataset.goo;
      }
      frame = window.requestAnimationFrame(step);
    };

    const start = (clientX: number, clientY: number) => {
      const box = hero.getBoundingClientRect();
      // Pressed again mid-scatter: keep the letters (and the running frame loop) and gather from here.
      const again = phase === "burst" || phase === "returning";
      if (!again) {
        ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
        canvas.width = Math.max(1, Math.round(box.width * ratio));
        canvas.height = Math.max(1, Math.round(box.height * ratio));
        ({ glyphs, atlas, width, height } = measure(hero, context, ratio));
        if (!glyphs.length) return end();
        // Phones: the liquid pass at one pixel per CSS pixel, its blur at half that.
        gooText?.setSize(width, height, coarse ? 1 : ratio, 0.5);
        ink = cssColorToRgb(getComputedStyle(root).getPropertyValue("--ink"));
      }
      centerX = clientX - box.left;
      centerY = clientY - box.top;
      maxDistance = Math.max(
        1,
        ...[
          [0, 0],
          [width, 0],
          [0, height],
          [width, height],
        ].map(([x, y]) => Math.hypot(x - centerX, y - centerY)),
      );
      // Each letter's slot: sorted by angle round the press point, spread evenly over the full circle,
      // always reached turning the same way, so the letters surround the press point whatever side
      // the text is on.
      const side = Math.min(width, height);
      ringOuter = Math.max(120, side * 0.32);
      ringInner = Math.max(70, side * 0.14);
      for (const glyph of glyphs) {
        const dx = (again ? glyph.x : glyph.hx) - centerX;
        const dy = (again ? glyph.y : glyph.hy) - centerY;
        glyph.startAngle = again ? Math.atan2(Math.sin(glyph.angle), Math.cos(glyph.angle)) : 0;
        glyph.startScale = again ? glyph.scale : 1;
        glyph.homeAngle = Math.atan2(dy, dx);
        glyph.homeRadius = Math.hypot(dx, dy);
        glyph.ringFactor = 0.7 + Math.random() * 0.6;
        // Nearer letters peel off first; the random part splits neighbours, so sentences break apart.
        glyph.delay = (glyph.homeRadius / maxDistance) * 0.45 + Math.random() * 0.25;
        glyph.targetScale = Math.min(0.9, Math.max(0.15, RING_LETTER_PX / Math.max(1, glyph.textHeight)));
        glyph.orbit = 0;
      }
      const byAngle = glyphs.slice().sort((a, b) => a.homeAngle - b.homeAngle);
      const first = byAngle[0].homeAngle;
      byAngle.forEach((glyph, rank) => {
        const slot = first + (rank / byAngle.length) * Math.PI * 2;
        let delta = (slot - glyph.homeAngle) % (Math.PI * 2);
        if (delta < 0) delta += Math.PI * 2;
        glyph.slotDelta = delta + glyph.seed * Math.PI * 0.5;
      });
      phase = "charging";
      charge = 0;
      chargeStart = performance.now();
      lastTime = chargeStart;
      // Draw the letters at home first, then hide the real text in the same frame: no flicker.
      draw();
      hero.setAttribute("data-gravity", "active");
      layer.dataset.phase = "charging";
      setTip("Hold 0%");
      if (!again) frame = window.requestAnimationFrame(step);
    };

    const release = (burst: boolean) => {
      if (phase !== "charging") return;
      pointerId = -1;
      const now = performance.now();
      charge = Math.min(1, (now - chargeStart) / chargeMs);
      if (!burst || charge < TAP_CHARGE) {
        startReturn(now);
        return;
      }
      phase = "burst";
      phaseStart = now;
      gooAtRelease = goo;
      layer.dataset.phase = "burst";
      const strength = 0.25 + 0.75 * charge;
      const reach = Math.hypot(width, height);
      for (const glyph of glyphs) {
        // Bunched in the middle, the letters' own offsets all point much the same way, so each is thrown
        // in an even random direction with only a slight lean outward: the scatter fills the whole hero.
        const offset = Math.hypot(glyph.x - centerX, glyph.y - centerY) || 1;
        const a = Math.random() * Math.PI * 2;
        let dx = Math.cos(a) + ((glyph.x - centerX) / offset) * 0.3;
        let dy = Math.sin(a) + ((glyph.y - centerY) / offset) * 0.3;
        const length = Math.hypot(dx, dy) || 1;
        dx /= length;
        dy /= length;
        // Speed scales with the hero, so a phone's burst fills its hero like a desktop's.
        const speed = reach * (0.5 + Math.random() * 1.4) * strength;
        glyph.vx = dx * speed;
        glyph.vy = dy * speed;
        glyph.spin = (Math.random() - 0.5) * 14 * strength;
      }
    };

    // A press only arms the effect: it starts once the press has lasted HOLD_DELAY_MS without moving,
    // so a click (or a tap, or the start of a drag or scroll) leaves the page exactly as it is.
    let pending: { id: number; x: number; y: number; touch: boolean; timer: number } | null = null;
    const disarm = () => {
      if (!pending) return;
      window.clearTimeout(pending.timer);
      pending = null;
    };
    const activate = () => {
      if (!pending) return;
      const { id, x, y, touch } = pending;
      pending = null;
      if (!canStart()) return;
      window.getSelection()?.removeAllRanges();
      pointerId = id;
      try {
        hero.setPointerCapture(id);
      } catch {
        // Capture is a nicety: release still arrives over the hero.
      }
      if (touch) {
        // Above the finger, where it isn't covered.
        const box = hero.getBoundingClientRect();
        moveTip(x - box.left - 30, y - box.top - 64);
      }
      start(x, y);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      if ((event.target as Element | null)?.closest("a, button, input, select, textarea, [role='button']")) return;
      if (!canStart()) return;
      disarm();
      pending = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        touch: event.pointerType === "touch",
        timer: window.setTimeout(activate, HOLD_DELAY_MS),
      };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pending?.id === event.pointerId) disarm();
      if (event.pointerId !== pointerId) return;
      release(true);
    };
    const onPointerCancel = (event: PointerEvent) => {
      if (pending?.id === event.pointerId) disarm();
      if (event.pointerId !== pointerId) return;
      release(false);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (pending?.id === event.pointerId && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > HOLD_SLOP_PX) disarm();
      if (event.pointerType === "touch") return;
      hovering = true;
      const box = hero.getBoundingClientRect();
      moveTip(event.clientX - box.left + 16, event.clientY - box.top + 18);
      layer.dataset.follow = "true";
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      hovering = false;
      delete layer.dataset.follow;
      if (phase === "idle") moveTip(restX, restY);
    };
    // A long press must not open the text menu or start a selection while charging.
    const blockWhileHolding = (event: Event) => {
      if (phase === "charging") event.preventDefault();
    };

    hero.addEventListener("pointerdown", onPointerDown);
    hero.addEventListener("pointerup", onPointerUp);
    hero.addEventListener("pointercancel", onPointerCancel);
    hero.addEventListener("lostpointercapture", onPointerUp);
    hero.addEventListener("pointermove", onPointerMove, { passive: true });
    hero.addEventListener("pointerleave", onPointerLeave, { passive: true });
    hero.addEventListener("contextmenu", blockWhileHolding);
    hero.addEventListener("selectstart", blockWhileHolding);

    return () => {
      cancelIdle(gooSetup);
      gooText?.destroy();
      disarm();
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      hero.removeAttribute("data-gravity");
      hero.removeEventListener("pointerdown", onPointerDown);
      hero.removeEventListener("pointerup", onPointerUp);
      hero.removeEventListener("pointercancel", onPointerCancel);
      hero.removeEventListener("lostpointercapture", onPointerUp);
      hero.removeEventListener("pointermove", onPointerMove);
      hero.removeEventListener("pointerleave", onPointerLeave);
      hero.removeEventListener("contextmenu", blockWhileHolding);
      hero.removeEventListener("selectstart", blockWhileHolding);
      delete layer.dataset.ready;
    };
  }, []);

  return (
    <div ref={layerRef} className="gravity-layer" data-phase="idle" aria-hidden="true">
      <canvas ref={canvasRef} className="gravity-canvas" width={1} height={1} />
      <canvas ref={gooRef} className="gravity-goo" width={1} height={1} />
      <span ref={tipRef} className="gravity-tip">
        Hold
      </span>
    </div>
  );
}
