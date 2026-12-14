"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowRightIcon } from "@/components/Icon";

const LINE = "Got something worth building?";
const ROWS = 4;
const COPIES = 8;
/** Fallback for the sweep's CSS duration (--shimmer-ms); the live value is read from .shimmer-window. */
const SWEEP_MS = 7000;
const BAND = 0.3;

/** Progress of cubic-bezier(.45, 0, .2, 1) at time fraction t (sampled; good enough for a delay). */
function eased(t: number) {
  const [x1, y1, x2, y2] = [0.45, 0, 0.2, 1];
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

const WORDS = ["Got", "something", "worth", "building?"];
/**
 * The lit words step down the rows and read as the sentence (user idea, 2026-12-13): "Got" at the left
 * gutter in the first row, "something" further right in the second, "worth" in the third, and
 * "building?" in the fourth, ending right where "Let's talk →" closes the row at the right gutter. Each
 * row's run of copies is shifted so that its word lands exactly on its step.
 */
const STEP_WORDS = [0, 1, 2, 3];

/**
 * The big "Let's talk →" (wider screens), one span per letter and one for the arrow, so each part
 * lights as the sweep passes it and stays lit (user decision, 2026-12-14): no letter waits for the
 * rest. Both the link and its lit copy use it, so they match exactly.
 */
function BigTalk() {
  return (
    <>
      <span className="shimmer-big-word">
        {Array.from("Let's talk", (char, index) => (
          <span className="shimmer-letter" key={index}>
            {char}
          </span>
        ))}
      </span>
      <span className="shimmer-letter">
        <ArrowRightIcon />
      </span>
    </>
  );
}

function Copies() {
  return (
    <span className="shimmer-run">
      {Array.from({ length: COPIES }, (_, copy) => (
    <span key={copy}>
      {WORDS.map((word, index) => (
        <span key={index}>
          <span className="shimmer-word" data-word={index}>
            {word}
          </span>{" "}
        </span>
      ))}
        </span>
      ))}
    </span>
  );
}

/**
 * The rows of repeats. In the base copy (`interactive`) "Let's talk →" is the wall's one link (user
 * decision, 2026-12-13: only it goes to Contact, not a click anywhere on the wall); the repeats are
 * decoration and hidden from assistive tech. The lit copy repeats it as plain, hidden text.
 */
function Rows({ interactive = false }: { interactive?: boolean }) {
  return (
    <span className="shimmer-rows">
      {Array.from({ length: ROWS }, (_, row) =>
        row === ROWS - 1 ? (
          <span className="shimmer-row shimmer-row--end" key={row}>
            <span className="shimmer-clip" aria-hidden="true">
              <Copies />
            </span>
            {interactive ? (
              <Link className="shimmer-cta" href="/contact" aria-label={`${LINE} Let's talk`}>
                Let&apos;s talk <ArrowRightIcon />
              </Link>
            ) : (
              <span className="shimmer-cta">
                Let&apos;s talk <ArrowRightIcon />
              </span>
            )}
          </span>
        ) : (
          <span className="shimmer-row" key={row} aria-hidden="true">
            <Copies />
          </span>
        ),
      )}
    </span>
  );
}

/** When the band's centre reaches x (0 to 1 across the block) on the first sweep, in ms. */
function sweepDelay(x: number, sweepMs: number) {
  // The band's left edge moves from -1 to 1/BAND band-widths; its centre is at (shift + 0.5) * BAND.
  const progress = (x / BAND - 0.5 + 1) / (1 / BAND + 1);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (eased(mid) < progress) lo = mid;
    else hi = mid;
  }
  return Math.round(lo * sweepMs);
}

/**
 * Home's closing call to action (user decision, 2026-12-13): "Got something worth building?" repeated
 * in four static rows, with one slow, soft light sweeping across them. One word per row lights as the
 * first sweep passes it and stays lit, stepping down the rows so the lit words read the sentence, and
 * "Let's talk →" ends the last row in full ink as the action: it alone links to Contact. The sweep is transform-only
 * (a moving window over a lit copy, see .shimmer-window), and runs only while the block is on screen.
 */
export function ShimmerWall() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wall = ref.current;
    if (!wall) return;
    const base = wall.querySelector(".shimmer-text > .shimmer-rows");
    if (!base) return;

    const litRows = wall.querySelectorAll<HTMLElement>(".shimmer-lit .shimmer-row");

    // Shift each row's run so its step word lands on its step, light that word, and time it to the sweep.
    const pick = () => {
      // The sweep crosses the rows (.shimmer-text), which on wider screens stop short of the big
      // "Let's talk"; positions and sweep timing are measured against them, not the whole wall.
      const box = (wall.querySelector(".shimmer-text") ?? wall).getBoundingClientRect();
      if (!box.width) return;
      const rows = base.querySelectorAll<HTMLElement>(":scope > .shimmer-row");
      const runs = (row: Element | undefined) => row?.querySelector<HTMLElement>(".shimmer-run");
      rows.forEach((row, index) => {
        // Back to the row's own CSS offset; the step shift is added on top of it below.
        for (const run of [runs(row), runs(litRows[index])]) if (run) run.style.marginInlineStart = "";
        row.querySelectorAll<HTMLElement>("[data-lit]").forEach((word) => delete word.dataset.lit);
      });

      const last = rows[rows.length - 1];
      const end = (last?.querySelector(".shimmer-clip") ?? wall).getBoundingClientRect().right;
      const cta = last?.querySelector(".shimmer-cta");
      const gutter = cta ? parseFloat(getComputedStyle(cta).paddingRight) || 24 : 24;
      const start = box.left + gutter;
      // The sweep's duration differs by screen size (CSS), so the word delays follow the live value.
      const sweepWindow = wall.querySelector(".shimmer-window");
      const sweepMs = (sweepWindow && parseFloat(getComputedStyle(sweepWindow).animationDuration) * 1000) || SWEEP_MS;

      // Each step's word in its row, its width, and where it sits inside one copy of the sentence.
      const steps = STEP_WORDS.map((wordIndex, step) => {
        const row = rows[step];
        const words = row ? Array.from(row.querySelectorAll<HTMLElement>(`.shimmer-word[data-word="${wordIndex}"]`)) : [];
        const copy = words[0]?.parentElement?.parentElement;
        if (!row || !words.length || !copy) return null;
        const first = words[0].getBoundingClientRect();
        const copyBox = copy.getBoundingClientRect();
        return { row, step, words, width: first.width, offset: first.left - copyBox.left, copyWidth: copyBox.width };
      });
      if (steps.some((item) => !item)) return;
      const valid = steps as NonNullable<(typeof steps)[number]>[];
      const copyWidth = valid[0].copyWidth;

      // Left edges step from the gutter to where "building?" ends at the row's end, roughly evenly...
      const count = valid.length;
      // "building?" sits one full grey sentence before "Let's talk" (user decision), where the screen is
      // wide enough to keep the steps roomy; on narrow screens it runs straight into "Let's talk".
      const lastWidth = valid[count - 1].width;
      const spaced = end - copyWidth - lastWidth;
      const lastLeft = spaced - start >= box.width * 0.35 ? spaced : end - lastWidth;
      const targets = valid.map((item, step) => start + ((lastLeft - start) * step) / (count - 1));
      // ...but nudged so no two rows start at the same point within a copy: the rows never line up.
      const phase = (step: number) => (((targets[step] - valid[step].offset) % copyWidth) + copyWidth) % copyWidth;
      const apart = (a: number, b: number) => {
        const gap = Math.abs(a - b) % copyWidth;
        return Math.min(gap, copyWidth - gap);
      };
      const fixed = [0, count - 1];
      for (let step = 1; step < count - 1; step += 1) {
        const even = targets[step];
        // Of the nudges that keep the words stepping right, the smallest that keeps this row clearly
        // apart from the others; failing that, the one that keeps it furthest apart.
        let best = even;
        let bestScore = -1;
        for (const nudge of [0, 0.08, -0.08, 0.16, -0.16, 0.24, -0.24, 0.32, -0.32, 0.4, -0.4]) {
          const candidate = even + nudge * copyWidth;
          const gap = (targets[count - 1] - targets[step - 1]) / (count - step + 1);
          if (candidate < targets[step - 1] + gap * 0.3 || candidate > targets[count - 1] - gap * 0.3) continue;
          targets[step] = candidate;
          const score = Math.min(...fixed.map((other) => apart(phase(step), phase(other))));
          if (score >= copyWidth * 0.16) {
            best = candidate;
            break;
          }
          if (score > bestScore) {
            best = candidate;
            bestScore = score;
          }
        }
        targets[step] = best;
        fixed.push(step);
      }

      valid.forEach(({ row, step, words, width }) => {
        const target = targets[step];
        // The first copy at or right of the target, so the shift is leftward and the row stays filled.
        const word = words.find((candidate) => candidate.getBoundingClientRect().left >= target - 0.5) ?? words[0];
        const shift = target - word.getBoundingClientRect().left;
        const own = parseFloat(getComputedStyle(runs(row) ?? row).marginInlineStart) || 0;
        for (const run of [runs(row), runs(litRows[step])]) if (run) run.style.marginInlineStart = `${own + shift}px`;
        word.dataset.lit = "";
        const x = (target + width / 2 - box.left) / box.width;
        word.style.setProperty("--worth-delay", `${sweepDelay(x, sweepMs)}ms`);
      });

      // The big "Let's talk" (wider screens) lights letter by letter, each as the band's centre
      // reaches it, and stays lit.
      wall.querySelectorAll<HTMLElement>(".shimmer-text > .shimmer-cta-big .shimmer-letter").forEach((letter) => {
        const letterBox = letter.getBoundingClientRect();
        if (!letterBox.width) {
          delete letter.dataset.lit;
          return;
        }
        letter.dataset.lit = "";
        const x = (letterBox.left + letterBox.width / 2 - box.left) / box.width;
        letter.style.setProperty("--worth-delay", `${sweepDelay(x, sweepMs)}ms`);
      });
    };
    pick();
    void document.fonts?.ready.then(pick);
    const resize = new ResizeObserver(pick);
    resize.observe(wall);

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) wall.dataset.active = "";
      else delete wall.dataset.active;
    });
    observer.observe(wall);
    return () => {
      resize.disconnect();
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className="shimmer-wall" data-line-reveal="off">
      <span className="shimmer-text">
        <Rows interactive />
        {/* Wider screens (user decisions, 2026-12-14): the rows take the left and "Let's talk →" stands
            big on the right as the link; the small one ending the last row is hidden there (CSS). It sits
            inside the sweep: grey until the light reaches it, then lit for good, ending the sentence. */}
        <Link className="shimmer-cta-big" href="/contact" aria-label={`${LINE} Let's talk`}>
          <BigTalk />
        </Link>
        <span className="shimmer-window" aria-hidden="true">
          <span className="shimmer-lit">
            <Rows />
            <span className="shimmer-cta-big">
              <BigTalk />
            </span>
          </span>
        </span>
      </span>
    </div>
  );
}
