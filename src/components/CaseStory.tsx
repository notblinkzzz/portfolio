"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRightIcon } from "@/components/Icon";
import { scrollWindowInstantly } from "@/components/lenisScroll";
import type { ProjectSection } from "@/types/content";

interface CaseStoryProps {
  sections: ProjectSection[];
}

const RESIZE_MS = 360;
const RESIZE_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** Phone accordion: folds start and end softly, and take longer the further the text moves
 * (a short topic folds quickly, a long one doesn't rush), within these bounds. */
/** cubic-bezier(0.45, 0, 0.2, 1): a soft start and a long, gentle settle. */
const foldEase = (t: number) => {
  const x1 = 0.45, y1 = 0, x2 = 0.2, y2 = 1;
  const bezier = (u: number, a: number, b: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u ** 2 * (1 - u) + u ** 3;
  // Solve x(u) = t by bisection (monotonic in u), then return y(u).
  let low = 0, high = 1, u = t;
  for (let i = 0; i < 20; i++) {
    u = (low + high) / 2;
    if (bezier(u, x1, x2) < t) low = u;
    else high = u;
  }
  return bezier(u, y1, y2);
};
const FOLD_MIN_MS = 380;
const FOLD_MAX_MS = 640;
const foldDuration = (distance: number) => Math.round(Math.min(FOLD_MAX_MS, Math.max(FOLD_MIN_MS, 300 + distance * 0.22)));

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Phones and narrow tablets show the topics as accordion rows (CSS, same breakpoint). */
const isAccordion = () => window.matchMedia("(max-width: 900px)").matches;

/**
 * The case study's story topics (problem, how it works, challenges, outcome) in one block
 * (user decision, 2026-12-10). It is a single-open accordion: each topic is an h2 wrapping a button,
 * followed by its panel. On desktop, CSS places the headings in the left column and the open panel
 * on the right, so it reads like tabs; on phones each panel opens under its heading.
 *
 * - Closed panels are hidden="until-found", so find-in-page still finds their text and opens them.
 * - Switching eases the block's height (no jump for the content below); the new text rises in and the
 *   open heading's hand-drawn underline draws on (CSS). Under reduced motion it switches instantly.
 * - Each topic but the last ends with "Next: …" (hidden on phones, where the next row is right there).
 * - Phones (≤900px, user decision 2026-12-10) show compact accordion rows with a +/− icon, and
 *   tapping the open row closes it (open = -1). On desktop the open tab can't be closed.
 *   There the panels themselves fold: the closing one shuts and fades while the opening one
 *   unfolds, so the rows glide instead of jumping.
 */
export function CaseStory({ sections }: CaseStoryProps) {
  const baseId = useId();
  const [open, setOpen] = useState(0);
  const [switched, setSwitched] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** The height the block had before a switch, while it eases to the new one. */
  const fromHeight = useRef<number | null>(null);
  const resizeTimer = useRef(0);
  /** Phone accordion: the topic that was open (and its height) before a switch, while panels fold. */
  const foldFrom = useRef<{ index: number; height: number; anchor: number; anchorTop: number } | null>(null);
  /** The panel still folding shut: the until-found effect leaves it visible until it's done. */
  const closingIndex = useRef(-1);
  /** Ends any fold in progress at once (a quick second tap). */
  const finishFolds = useRef<(() => void) | null>(null);

  function select(next: number) {
    const root = rootRef.current;
    if (!root) return;
    const accordion = isAccordion();
    if (next === open) {
      if (!accordion) return;
      next = -1;
    }
    window.clearTimeout(resizeTimer.current);
    finishFolds.current?.();
    const reduced = prefersReducedMotion();
    if (accordion) {
      const current = open >= 0 ? panelRefs.current[open] : null;
      // The tapped row stays put on screen while the panels fold (see the fold effect).
      const anchor = next >= 0 ? next : open;
      foldFrom.current = reduced
        ? null
        : {
            index: open,
            height: current?.getBoundingClientRect().height ?? 0,
            anchor,
            anchorTop: tabRefs.current[anchor]?.getBoundingClientRect().top ?? 0,
          };
      fromHeight.current = null;
    } else {
      fromHeight.current = reduced ? null : root.getBoundingClientRect().height;
    }
    setSwitched(true);
    setOpen(next);
  }

  // Phone accordion: fold the old panel shut and the new one open (height and vertical padding, with
  // a fade on the closing one), frame by frame. Starts before paint, so neither panel ever shows at
  // its final size first.
  // When the closing topic sits above the tapped one, it closes at once and the opened heading is
  // pinned just under the sticky site header (its scroll-margin-top) in the same pre-paint step,
  // then re-pinned every frame while the new topic unfolds below it. The pin is an absolute
  // position, so a scroll adjustment by the browser (iOS Safari) is corrected the next frame instead
  // of piling up. (Relative per-frame corrections overshot and bounced on iOS.)
  useLayoutEffect(() => {
    const root = rootRef.current;
    const plan = foldFrom.current;
    foldFrom.current = null;
    if (!root || !plan) return;
    const closing = plan.index >= 0 ? panelRefs.current[plan.index] : null;
    const opening = open >= 0 ? panelRefs.current[open] : null;
    if (!closing && !opening) return;

    type Fold = { panel: HTMLElement; from: number[]; to: number[]; fade: boolean };
    const folds: Fold[] = [];
    const paddings = (panel: HTMLElement) => {
      const style = getComputedStyle(panel);
      return [parseFloat(style.paddingTop), parseFloat(style.paddingBottom)];
    };
    const html = document.documentElement;
    // Pause Chrome's scroll anchoring while panels fold; iOS Safari has none.
    html.style.overflowAnchor = "none";
    const anchorTab = tabRefs.current[plan.anchor];
    const closingAbove = Boolean(closing && opening && plan.index < open);
    const openedHeading = anchorTab?.parentElement ?? null;
    const pin = () => {
      if (!closingAbove || !openedHeading) return;
      const margin = parseFloat(getComputedStyle(openedHeading).scrollMarginTop) || 0;
      const offset = openedHeading.getBoundingClientRect().top - margin;
      if (Math.abs(offset) > 1) scrollWindowInstantly(window.scrollY + offset);
    };
    pin();
    if (closing && !closingAbove) {
      // React has hidden it already; show it again (the open-panel padding comes back) while it folds.
      closingIndex.current = plan.index;
      closing.removeAttribute("hidden");
      folds.push({ panel: closing, from: [plan.height, ...paddings(closing)], to: [0, 0, 0], fade: true });
    }
    if (opening) {
      folds.push({ panel: opening, from: [0, 0, 0], to: [opening.getBoundingClientRect().height, ...paddings(opening)], fade: false });
    }
    const ms = foldDuration(Math.max(...folds.map((fold) => Math.max(fold.from[0], fold.to[0]))));
    const apply = (progress: number) => {
      const eased = foldEase(progress);
      for (const { panel, from, to, fade } of folds) {
        const [height, top, bottom] = from.map((value, i) => value + (to[i] - value) * eased);
        panel.style.height = `${height}px`;
        panel.style.paddingTop = `${top}px`;
        panel.style.paddingBottom = `${bottom}px`;
        if (fade) panel.style.opacity = String(Math.max(0, 1 - progress / 0.55));
      }
    };
    // Safety net: the opened topic's heading must end up on screen, below the sticky site header
    // (its scroll-margin-top). If anything left it under the header or above the screen, glide it back.
    const revealOpened = () => {
      const heading = open >= 0 ? tabRefs.current[open]?.parentElement : null;
      if (!heading) return;
      const margin = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
      if (heading.getBoundingClientRect().top < margin - 1) {
        heading.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "instant" : "smooth" });
      }
    };
    if (!folds.length) {
      html.style.removeProperty("overflow-anchor");
      return;
    }
    for (const { panel } of folds) panel.style.overflow = "hidden";
    root.dataset.resizing = "true";
    apply(0);

    let done = false;
    let frame = 0;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      finishFolds.current = null;
      for (const { panel } of folds) {
        for (const property of ["overflow", "height", "padding-top", "padding-bottom", "opacity"]) panel.style.removeProperty(property);
      }
      if (closing && !closingAbove) closing.setAttribute("hidden", "until-found");
      closingIndex.current = -1;
      html.style.removeProperty("overflow-anchor");
      delete root.dataset.resizing;
      pin();
      if (!closingAbove) revealOpened();
    };
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / ms);
      apply(progress);
      pin();
      if (progress < 1) frame = requestAnimationFrame(tick);
      else finish();
    };
    frame = requestAnimationFrame(tick);
    finishFolds.current = finish;
  }, [open]);

  // Ease from the old height to the new one. Runs before paint, so the jump is never shown.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const from = fromHeight.current;
    fromHeight.current = null;
    if (!root || from === null) return;
    root.style.transition = "none";
    root.style.height = "auto";
    const to = root.getBoundingClientRect().height;
    if (Math.abs(to - from) < 1) {
      root.style.removeProperty("height");
      root.style.removeProperty("transition");
      return;
    }
    root.style.height = `${from}px`;
    root.dataset.resizing = "true";
    void root.offsetHeight;
    root.style.transition = `height ${RESIZE_MS}ms ${RESIZE_EASE}`;
    root.style.height = `${to}px`;
    const finish = () => {
      window.clearTimeout(resizeTimer.current);
      root.removeEventListener("transitionend", onEnd);
      root.style.removeProperty("height");
      root.style.removeProperty("transition");
      delete root.dataset.resizing;
    };
    const onEnd = (event: TransitionEvent) => {
      if (event.target === root && event.propertyName === "height") finish();
    };
    root.addEventListener("transitionend", onEnd);
    resizeTimer.current = window.setTimeout(finish, RESIZE_MS + 140);
  }, [open]);

  // Closed panels stay findable: find-in-page reveals hidden="until-found" content and fires
  // beforematch, which opens that topic. React only knows boolean hidden, so upgrade it here.
  useEffect(() => {
    const cleanups = panelRefs.current.map((panel, index) => {
      if (!panel) return () => undefined;
      if (index !== open && index !== closingIndex.current) panel.setAttribute("hidden", "until-found");
      const onMatch = () => select(index);
      panel.addEventListener("beforematch", onMatch);
      return () => panel.removeEventListener("beforematch", onMatch);
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  });

  useEffect(
    () => () => {
      window.clearTimeout(resizeTimer.current);
      finishFolds.current?.();
    },
    [],
  );

  // Each underline spans the heading's last line, not the whole column: a wrapped heading's box is as
  // wide as the column, so CSS alone would run the stroke past the text. Re-measured when the width
  // changes and once the display font has loaded.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const labels = Array.from(root.querySelectorAll<HTMLElement>(".story-label"));
    let lastWidth = -1;
    const measure = () => {
      labels.forEach((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        const lines = Array.from(range.getClientRects()).filter((rect) => rect.width > 0);
        const last = lines[lines.length - 1];
        if (!last) return;
        const width = last.right - label.getBoundingClientRect().left;
        label.style.setProperty("--stroke-w", `${Math.ceil(width + 3)}px`);
      });
    };
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width === lastWidth) return;
      lastWidth = width;
      measure();
    });
    observer.observe(root);
    measure();
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => observer.disconnect();
  }, []);

  function goNext(next: number) {
    select(next);
    tabRefs.current[next]?.focus({ preventScroll: true });
    // Read from the top of the new topic if the block's top has scrolled away.
    const root = rootRef.current;
    if (root && root.getBoundingClientRect().top < 0) {
      root.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "instant" : "smooth" });
    }
  }

  return (
    <section
      ref={rootRef}
      className="case-section case-story section-rule"
      aria-label="Project story"
      data-reveal="copy"
      data-switched={switched ? "true" : undefined}
    >
      {sections.map((section, index) => {
        const tabId = `${baseId}-tab-${index}`;
        const panelId = `${baseId}-panel-${index}`;
        const isOpen = index === open;
        const next = sections[index + 1];
        // Stagger index for the rise-in: paragraphs, then each part, then the Next link.
        let step = 0;
        return (
          <div className="story-topic" key={section.heading} style={{ "--row": index + 1 } as CSSProperties}>
            <h2 className="story-heading">
              <button
                ref={(element) => {
                  tabRefs.current[index] = element;
                }}
                id={tabId}
                type="button"
                className="story-tab"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => select(index)}
              >
                <span className="story-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <span className="story-label" data-stroke={(index % 4) + 1}>{section.heading}</span>
                <span className="story-toggle" aria-hidden="true" />
              </button>
            </h2>
            <div
              ref={(element) => {
                panelRefs.current[index] = element;
              }}
              id={panelId}
              role="region"
              aria-labelledby={tabId}
              className="story-panel"
              hidden={!isOpen}
            >
              {section.body?.map((paragraph) => (
                <p key={paragraph} style={{ "--i": step++ } as CSSProperties}>{paragraph}</p>
              ))}
              {section.parts?.map((part) => (
                <div className="case-part" key={part.heading} style={{ "--i": step++ } as CSSProperties}>
                  <h3>{part.heading}</h3>
                  {part.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              ))}
              {next ? (
                <button type="button" className="text-link story-next" style={{ "--i": step++ } as CSSProperties} onClick={() => goNext(index + 1)}>
                  Next: {next.heading} <ArrowRightIcon />
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </section>
  );
}
