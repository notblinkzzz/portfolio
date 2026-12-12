/**
 * Redraws page content into a 2D canvas for the liquid blobs' textures: glyphs placed exactly where the
 * layout puts them (`drawGlyphs`), and a whole section repainted in the opposite theme
 * (`drawOppositeTheme`). Both run once per texture build, never per frame.
 */

type Rgba = [number, number, number, number];

/** A word's current reveal offset (px), so glyphs are placed where the layout puts them, even mid-slide. */
export function wordShift(node: Node) {
  const word = node.parentElement?.closest<HTMLElement>(".reveal-lw");
  if (!word) return { x: 0, y: 0 };
  const value = getComputedStyle(word).translate;
  if (!value || value === "none") return { x: 0, y: 0 };
  const [x = 0, y = 0] = value.split(" ").map((part) => parseFloat(part) || 0);
  return { x, y };
}

const ascents = new Map<string, number>();

/** Draws the glyphs of `element`'s own text nodes (or all of them, `deep`) with the current fillStyle. */
export function drawGlyphs(context: CanvasRenderingContext2D, element: HTMLElement, origin: DOMRect, deep = true) {
  const style = getComputedStyle(element);
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.font = font;
  context.textBaseline = "alphabetic";
  let ascent = ascents.get(font);
  if (ascent === undefined) {
    ascent = context.measureText("H").fontBoundingBoxAscent;
    ascents.set(font, ascent);
  }
  const upper = style.textTransform === "uppercase";
  const range = document.createRange();
  const nodes: Text[] = [];
  if (deep) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  } else {
    element.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) nodes.push(node as Text);
    });
  }
  for (const node of nodes) {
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

// The two themes' page and ink colours (mirrors --canvas and --ink in globals.css).
const DARK = { canvas: [8, 8, 8], ink: [243, 242, 237] };
const LIGHT = { canvas: [239, 238, 233], ink: [10, 10, 10] };

function parse(color: string): Rgba {
  const match = color.match(/rgba?\(([^)]+)\)/);
  if (!match) return [0, 0, 0, 0];
  const [r, g, b, a = "1"] = match[1].split(/[\s,/]+/).filter(Boolean);
  return [parseFloat(r), parseFloat(g), parseFloat(b), parseFloat(a)];
}

const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Maps a colour of the current theme to the same role in the opposite theme: its place between the
 * current page colour and ink is kept, painted between the other theme's page colour and ink.
 */
export function oppositeColourMapper() {
  const light = document.documentElement.dataset.theme === "light";
  const from = light ? LIGHT : DARK;
  const to = light ? DARK : LIGHT;
  const base = luminance(from.canvas);
  const span = luminance(from.ink) - base;
  const mapColour = (color: string) => {
    const [r, g, b, a] = parse(color);
    const t = Math.min(1, Math.max(0, (luminance([r, g, b]) - base) / span));
    const mix = (i: number) => Math.round(to.canvas[i] + (to.ink[i] - to.canvas[i]) * t);
    return { css: `rgba(${mix(0)}, ${mix(1)}, ${mix(2)}, ${a})`, alpha: a };
  };
  return Object.assign(mapColour, { page: `rgb(${to.canvas.join(", ")})` });
}

function hidden(element: Element, style: CSSStyleDeclaration) {
  if (style.display === "none" || style.visibility === "hidden") return true;
  // Reveal words fade in; they are drawn as they will settle.
  if (parseFloat(style.opacity) === 0 && !element.classList.contains("reveal-lw")) return true;
  if (element.classList.contains("visually-hidden")) return true;
  if (element.getAttribute("aria-hidden") === "true" && element.tagName.toLowerCase() === "svg") return true;
  return false;
}

/**
 * Paints `root` (the rect `origin`) into `context` as it would look in the opposite theme: page colour,
 * element backgrounds and borders, and text, all colour-mapped. Elements matching `skip` are left out
 * (along with their contents). Decorative SVG icons and background images are not drawn.
 */
export function drawOppositeTheme(context: CanvasRenderingContext2D, root: HTMLElement, origin: DOMRect, skip: string) {
  const map = oppositeColourMapper();
  context.fillStyle = map.page;
  context.fillRect(0, 0, origin.width, origin.height);

  const visit = (element: HTMLElement) => {
    if (element.matches(skip)) return;
    const style = getComputedStyle(element);
    if (hidden(element, style)) return;
    const shift = element.classList.contains("reveal-lw") ? wordShift(element.firstChild ?? element) : { x: 0, y: 0 };
    const rect = element.getBoundingClientRect();
    const x = rect.left - origin.left - shift.x;
    const y = rect.top - origin.top - shift.y;

    const background = map(style.backgroundColor);
    if (background.alpha > 0 && rect.width && rect.height) {
      context.fillStyle = background.css;
      context.beginPath();
      context.roundRect(x, y, rect.width, rect.height, Math.min(parseFloat(style.borderTopLeftRadius) || 0, rect.height / 2));
      context.fill();
    }
    (["Top", "Right", "Bottom", "Left"] as const).forEach((side) => {
      const widthPx = parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) || 0;
      if (!widthPx || style.getPropertyValue(`border-${side.toLowerCase()}-style`) === "none") return;
      const border = map(style.getPropertyValue(`border-${side.toLowerCase()}-color`));
      if (border.alpha <= 0) return;
      context.fillStyle = border.css;
      if (side === "Top") context.fillRect(x, y, rect.width, widthPx);
      if (side === "Bottom") context.fillRect(x, y + rect.height - widthPx, rect.width, widthPx);
      if (side === "Left") context.fillRect(x, y, widthPx, rect.height);
      if (side === "Right") context.fillRect(x + rect.width - widthPx, y, widthPx, rect.height);
    });

    const ink = map(style.color);
    if (ink.alpha > 0) {
      context.fillStyle = ink.css;
      drawGlyphs(context, element, origin, false);
    }
    for (const child of element.children) visit(child as HTMLElement);
  };
  for (const child of root.children) visit(child as HTMLElement);
}
