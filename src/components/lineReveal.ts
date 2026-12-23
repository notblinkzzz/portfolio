/**
 * Line-by-line scroll reveals for body text.
 *
 * Every visible text node inside `main` and the site footer is split into word spans
 * (real spaces stay as text, so copying and screen readers are unchanged). Words are
 * grouped into visual lines by their layout position, and each line fades and lifts in
 * on its own as it crosses the enter line, then resets once fully off screen so it
 * replays on return. Lines that left through the top come back from above.
 *
 * Positions come from offsetTop (layout only), so entrance transforms never skew them.
 *
 * Page reads (styles, positions) and page writes are kept in separate passes: mixing them makes the
 * browser restyle or lay out the page again for every element.
 */

const SCOPE = "main, .site-footer";
/** Text inside these keeps its own behaviour (headlines, media, client islands, controls). */
const EXCLUDED = [
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "button",
  "input",
  "select",
  "textarea",
  "canvas",
  "video",
  "iframe",
  "dialog",
  "form",
  ".button",
  ".visually-hidden",
  ".tech-stack",
  "[data-reveal='heading']",
  "[data-reveal='media']",
  "[data-reveal='copy']",
  "[data-reveal='label']",
  "[data-line-reveal='off']",
  "[data-line-unit]",
].join(",");

/**
 * Non-text pieces revealed whole with the line they sit on (never split, so React keeps its DOM):
 * arrow icons beside link text, and anything marked data-line-unit (the copy-email button,
 * back-to-top, the CV heading's arrow and wavy line). Pill buttons (.button) stay excluded.
 */
const UNIT_SELECTOR = "svg.icon, [data-line-unit]";
/** Like EXCLUDED, but a marked unit may sit inside a plain button (e.g. the CV heading's arrow). */
const UNIT_BLOCKERS = EXCLUDED.split(",")
  .filter((selector) => selector !== "button" && selector !== "svg" && selector !== "[data-line-unit]")
  .join(",");

const ENTER_RATIO = 0.88;
const STAGGER_MS = 70;
const MAX_STAGGER_STEPS = 10;
const TRANSITION_MS = 500;
/** Ordinary spaces only: no-break spaces stay inside their word. */
const SPACE_SPLIT = /([ \t\n\r\f]+)/;

interface Line {
  words: Element[];
  top: number;
  bottom: number;
  state: "in" | "out" | null;
  from: "above" | "below";
}

interface Block {
  owner: HTMLElement;
  words: Element[];
  lines: Line[];
  settleTimer: number;
}

export interface LineRevealHandle {
  scan: (scope: ParentNode) => void;
  update: (options?: { pageEnd?: boolean }) => void;
  /** While held, nothing reveals: lines stay hidden (used under the page transition's water). */
  hold: (held: boolean) => void;
  destroy: () => void;
}

/** Document tops of offset parents, shared by every word measured in one pass. */
type ParentTops = Map<HTMLElement, number>;

function documentTop(element: HTMLElement, tops: ParentTops): number {
  const parent = element.offsetParent as HTMLElement | null;
  if (!parent) return element.offsetTop;
  let parentTop = tops.get(parent);
  if (parentTop === undefined) {
    parentTop = documentTop(parent, tops);
    tops.set(parent, parentTop);
  }
  return parentTop + element.offsetTop;
}

/** Layout box for a word or unit; an SVG has no offset box, so its nearest HTML ancestor stands in. */
function boxOf(element: Element, tops: ParentTops) {
  let target: Element | null = element;
  while (target && !(target instanceof HTMLElement)) target = target.parentElement;
  if (!target) return null;
  const html = target as HTMLElement;
  return { top: documentTop(html, tops), height: html.offsetHeight, width: html.offsetWidth };
}

export function createLineReveal(): LineRevealHandle {
  const blocks = new Map<HTMLElement, Block>();
  const displayCache = new WeakMap<Element, string>();
  let measureFrame = 0;

  const displayOf = (element: Element) => {
    let display = displayCache.get(element);
    if (display === undefined) {
      display = getComputedStyle(element).display;
      displayCache.set(element, display);
    }
    return display;
  };

  /** Nearest ancestor that lays out its own lines (not inline). */
  const ownerOf = (node: Node) => {
    let element = node.parentElement;
    while (element) {
      const display = displayOf(element);
      if (display !== "inline" && display !== "contents") return element;
      if (element.matches(SCOPE)) return element;
      element = element.parentElement;
    }
    return null;
  };

  const measure = (block: Block, tops: ParentTops) => {
    const previous = new Map<Element, Line["state"]>();
    block.lines.forEach((line) => line.words.forEach((word) => previous.set(word, line.state)));

    const lines: Line[] = [];
    let current: Line | null = null;
    block.words.forEach((word) => {
      if (!word.isConnected) return;
      const box = boxOf(word, tops);
      if (!box || (!box.height && !box.width)) return; // not rendered (display: none)
      const top = box.top;
      const bottom = top + box.height;
      if (current && top < current.top + Math.max(1, (current.bottom - current.top) * 0.5)) {
        current.words.push(word);
        current.bottom = Math.max(current.bottom, bottom);
        return;
      }
      const state = previous.get(word) ?? null;
      current = { words: [word], top, bottom, state, from: "below" };
      lines.push(current);
    });
    block.lines = lines;
  };

  const measureAll = () => {
    const tops: ParentTops = new Map();
    blocks.forEach((block, owner) => {
      if (!owner.isConnected) {
        window.clearTimeout(block.settleTimer);
        blocks.delete(owner);
        return;
      }
      measure(block, tops);
    });
  };

  const setLine = (line: Line, state: "in" | "out", delay: number) => {
    line.state = state;
    const lineDelay = `${delay}ms`;
    // Only what changed is written: every write restyles the word and wakes the observers watching it.
    // (No delay means 0ms and no side means from below, as in globals.css.)
    line.words.forEach((word) => {
      const { style } = word as HTMLElement | SVGElement;
      if ((style.getPropertyValue("--line-delay") || "0ms") !== lineDelay) style.setProperty("--line-delay", lineDelay);
      if ((word.getAttribute("data-line-from") ?? "below") !== line.from) word.setAttribute("data-line-from", line.from);
      if (word.getAttribute("data-line") !== state) word.setAttribute("data-line", state);
    });
  };

  const settle = (block: Block, wait: number) => {
    window.clearTimeout(block.settleTimer);
    if (!block.lines.every((line) => line.state === "in")) {
      block.owner.removeAttribute("data-settled");
      return;
    }
    block.settleTimer = window.setTimeout(() => {
      if (block.lines.every((line) => line.state === "in")) block.owner.setAttribute("data-settled", "true");
    }, wait + TRANSITION_MS);
  };

  let held = false;

  const update = ({ pageEnd = false } = {}) => {
    const viewport = window.innerHeight;
    const scroll = window.scrollY;
    const enter = viewport * ENTER_RATIO;
    const entering: { line: Line; block: Block; top: number }[] = [];
    const changed = new Set<Block>();

    blocks.forEach((block) => {
      block.lines.forEach((line) => {
        const top = line.top - scroll;
        const bottom = line.bottom - scroll;
        const reachable = !held && bottom > 0 && (top < enter || (pageEnd && top < viewport));
        if (line.state !== "in" && reachable) {
          entering.push({ line, block, top });
        } else if (line.state !== "out" && !reachable && (line.state === null || bottom <= 0 || top >= viewport)) {
          line.from = bottom <= 0 ? "above" : "below";
          setLine(line, "out", 0);
          changed.add(block);
        }
      });
    });

    // Lines revealed in the same frame cascade: top-down from below, bottom-up from above.
    const fromBelow = entering.filter(({ line }) => line.from === "below").sort((a, b) => a.top - b.top);
    const fromAbove = entering.filter(({ line }) => line.from === "above").sort((a, b) => b.top - a.top);
    const settleWait = new Map<Block, number>();
    [fromBelow, fromAbove].forEach((group) => {
      group.forEach(({ line, block }, index) => {
        const delay = Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS;
        setLine(line, "in", delay);
        changed.add(block);
        settleWait.set(block, Math.max(settleWait.get(block) ?? 0, delay));
      });
    });

    changed.forEach((block) => settle(block, settleWait.get(block) ?? 0));
  };

  const split = (text: Text, owner: HTMLElement) => {
    const value = text.nodeValue ?? "";
    const fragment = document.createDocumentFragment();
    const words: HTMLElement[] = [];
    const layout = displayOf(owner);
    // In flex and grid containers each text run is its own item: keep it whole so gaps stay intact.
    const parts = /flex|grid/.test(layout) ? [value.trim()] : value.split(SPACE_SPLIT);
    if (/flex|grid/.test(layout)) {
      const leading = value.match(/^\s*/)?.[0] ?? "";
      const trailing = value.match(/\s*$/)?.[0] ?? "";
      if (leading) fragment.append(leading);
      const word = document.createElement("line-word");
      word.className = "reveal-lw";
      word.textContent = parts[0];
      fragment.append(word);
      words.push(word);
      if (trailing) fragment.append(trailing);
    } else {
      parts.forEach((part) => {
        if (!part) return;
        if (/^[ \t\n\r\f]+$/.test(part)) {
          fragment.append(part);
          return;
        }
        const word = document.createElement("line-word");
        word.className = "reveal-lw";
        word.textContent = part;
        fragment.append(word);
        words.push(word);
      });
    }
    words.forEach((word) => word.setAttribute("data-line", "out"));
    text.replaceWith(fragment);
    return words;
  };

  const scan = (scope: ParentNode) => {
    const roots: Element[] =
      scope instanceof Element && scope.closest(SCOPE) ? [scope] : Array.from(scope.querySelectorAll(SCOPE));

    const added = new Set<Block>();
    const blockFor = (owner: HTMLElement) => {
      let block = blocks.get(owner);
      if (!block) {
        block = { owner, words: [], lines: [], settleTimer: 0 };
        blocks.set(owner, block);
        owner.setAttribute("data-lines", "");
        resizeObserver.observe(owner);
      }
      return block;
    };

    // Read first: which text and units to take, and the element that lays each one out.
    const texts: { text: Text; owner: HTMLElement }[] = [];
    const units: { unit: HTMLElement | SVGElement; owner: HTMLElement }[] = [];
    roots.forEach((root) => {
      // Text split by an earlier controller (e.g. the footer, which persists across routes).
      root.querySelectorAll<Element>(".reveal-lw, .reveal-unit").forEach((word) => {
        const owner = word.closest<HTMLElement>("[data-lines]");
        if (!owner || blocks.get(owner)?.words.includes(word)) return;
        const block = blockFor(owner);
        block.words.push(word);
        added.add(block);
      });

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          if (!node.nodeValue?.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent || parent.classList.contains("reveal-lw")) return NodeFilter.FILTER_REJECT;
          if (parent.closest(EXCLUDED)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      while (walker.nextNode()) {
        const text = walker.currentNode as Text;
        const owner = ownerOf(text);
        if (owner && !owner.closest(EXCLUDED)) texts.push({ text, owner });
      }

      root.querySelectorAll<HTMLElement | SVGElement>(UNIT_SELECTOR).forEach((unit) => {
        if (unit.classList.contains("reveal-unit")) return;
        const parent = unit.parentElement;
        if (!parent) return;
        if (unit.hasAttribute("data-line-unit")) {
          if (parent.closest(UNIT_BLOCKERS)) return;
        } else if (parent.closest(EXCLUDED)) {
          // Icons follow the same rule as text (so pill buttons, dialogs and islands keep theirs).
          return;
        }
        const owner = ownerOf(unit);
        if (owner && !owner.closest(UNIT_BLOCKERS)) units.push({ unit, owner });
      });
    });

    // Then write.
    texts.forEach(({ text, owner }) => {
      const block = blockFor(owner);
      block.words.push(...split(text, owner));
      added.add(block);
    });
    // A unit is already on screen (unlike freshly split words), so its first hide must be
    // instant: otherwise it would start fading out and the reveal would just reverse that.
    units.forEach(({ unit, owner }) => {
      unit.style.setProperty("transition", "none");
      unit.classList.add("reveal-unit");
      unit.setAttribute("data-line", "out");
      const block = blockFor(owner);
      block.words.push(unit);
      added.add(block);
    });
    units.forEach(({ unit }) => void getComputedStyle(unit).opacity);
    units.forEach(({ unit }) => unit.style.removeProperty("transition"));

    if (!added.size) return;
    const tops: ParentTops = new Map();
    added.forEach((block) => {
      block.words = block.words.filter((word) => word.isConnected);
      // Keep document order: words added later may sit earlier in the block.
      block.words.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      measure(block, tops);
    });
    update();
  };

  const scheduleMeasure = () => {
    if (measureFrame) return;
    measureFrame = window.requestAnimationFrame(() => {
      measureFrame = 0;
      measureAll();
      update();
    });
  };

  const resizeObserver = new ResizeObserver(scheduleMeasure);
  // Content above a block can move it without resizing it (images, fonts), so watch the page too.
  resizeObserver.observe(document.body);
  void document.fonts?.ready.then(scheduleMeasure);

  return {
    scan,
    update,
    hold: (value: boolean) => {
      held = value;
    },
    destroy: () => {
      if (measureFrame) window.cancelAnimationFrame(measureFrame);
      resizeObserver.disconnect();
      blocks.forEach((block) => window.clearTimeout(block.settleTimer));
    },
  };
}
