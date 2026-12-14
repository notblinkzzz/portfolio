/**
 * Shared letter atlas for the canvas letter effects (About's GravityHold, Contact's ZeroGravity):
 * measures every visible letter of some text from layout and draws each distinct letter once into a
 * sprite atlas, so a frame only copies sprites. Letters at home can be copied 1:1 onto whole device
 * pixels (restX/restY), so swapping the real text for the canvas is seamless both ways.
 */

export interface LetterStyle {
  font: string;
  color: string;
  /** The text's own CSS filter (the heading's rough edge on desktop), baked into its sprites. */
  filter: string;
  /** Room round each letter in its atlas cell (CSS px): heavy letters' ink overhangs their advance. */
  padX: number;
  padY: number;
}

export interface Sprite {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
}

/** A measured letter: what it is, its sprite, and where it sits at home (relative to the root). */
export interface BaseLetter {
  char: string;
  style: number;
  /** The letter's cell in the atlas (atlas pixels) and its drawn size (CSS pixels). */
  sprite: Sprite;
  /** Home: centre of the letter, relative to the root. */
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
}

const ATLAS_WIDTH = 2048;
/** Empty pixels between atlas cells, so smoothing never picks up a neighbour's edge. */
const CELL_GUTTER = 2;

export function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function fontOf(styles: CSSStyleDeclaration) {
  return `${styles.fontStyle} ${styles.fontWeight} ${styles.fontSize} ${styles.fontFamily}`;
}


/**
 * Every visible letter inside `scope` within `root`, with its home position (relative to `root`) and
 * style, plus a sprite atlas holding each distinct letter once. `make` adds a caller's own fields.
 */
export function measureLetters<T extends BaseLetter>(
  root: HTMLElement,
  scope: string,
  context: CanvasRenderingContext2D,
  ratio: number,
  make: (letter: BaseLetter) => T,
) {
  const origin = root.getBoundingClientRect();
  const glyphs: T[] = [];
  const styles: LetterStyle[] = [];
  const styleIndex = new Map<string, number>();
  const metrics = new Map<string, { ascent: number; descent: number }>();
  const range = document.createRange();

  root.querySelectorAll<HTMLElement>(scope).forEach((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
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
        glyphs.push(
          make({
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
          }),
        );
      }
    }
  });
  range.detach();

  // Each distinct letter is drawn once into an atlas; frames then only copy sprites (cheap on phones,
  // where drawing ~500 letters as text every frame was not).
  const cells = new Map<string, Sprite>();
  const order: { key: string; glyph: T; w: number; h: number }[] = [];
  const keyOf = (glyph: T) =>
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
  return { letters: glyphs, styles, atlas, width: origin.width, height: origin.height };
}
