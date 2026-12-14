"use client";

import Image from "next/image";
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from "motion/react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { BrowserWindow } from "@/components/BrowserWindow";
import { ArrowRightIcon, ArrowUpRightIcon, RestartIcon } from "@/components/Icon";

export interface GalleryShot {
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  step: string;
  /** The screen's own short name (its viewer tab). Falls back to the step. */
  label?: string;
}

interface GalleryViewerProps {
  shots: GalleryShot[];
}

const SWIPE_DISTANCE = 50;
/** Carousel drag thresholds, the same as the projects preview card (InteractiveProjectPreview). */
const DRAG_DISTANCE = 60;
const DRAG_VELOCITY = 400;
const SLIDE_TRANSITION = { type: "tween", duration: 0.6, ease: [0.32, 0.72, 0, 1] } as const;
/** "Start over" sweeps back across every screen in one longer, smooth move. */
const REWIND_TRANSITION = { type: "tween", duration: 0.9, ease: [0.65, 0, 0.35, 1] } as const;


/**
 * Case-study Screens: a peek carousel (one large screen centred, its neighbours dimmed at the edges)
 * plus the full-screen viewer.
 * - It moves only on visitor input: drag or swipe, the arrows, or Left/Right (Home/End) on the focused
 *   carousel. No autoplay. It stops at the ends; on the last screen Next becomes "Start over", which
 *   sweeps back to the first.
 * - The centred screen opens the shared native <dialog> viewer, framed as a browser window
 *   (BrowserWindow): one tab per screen, back/forward (and keys, swipe) step through them and stop at
 *   the ends, reload starts over from the first, and the address bar shows the caption as a slug.
 *   A peeking screen moves the carousel to it instead.
 * - Closing the viewer moves the carousel to the screen last shown there and focuses it.
 * - Motion drives the slide (approved for this carousel, 2026-12-10). Reduced motion jumps instead.
 */
export function GalleryViewer({ shots }: GalleryViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const indexRef = useRef(0);
  const draggedRef = useRef(false);
  const rewindRef = useRef(false);
  const swipeStart = useRef<number | null>(null);
  const captionId = useId();
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const [active, setActive] = useState(0);
  const [index, setIndex] = useState(0);
  const [stride, setStride] = useState(0);
  /** The viewer's reload after its "can't be reached" page: loads the image again. */
  const [refreshes, setRefreshes] = useState(0);
  const count = shots.length;
  const current = shots[index];
  const shown = shots[active];

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  // One slide plus the gap: how far the track moves per screen. Re-measured whenever the width changes.
  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const measure = () => {
      const slide = track.firstElementChild as HTMLElement | null;
      if (!slide) return;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      // The exact layout width: offsetWidth rounds to whole pixels, which adds up over nine moves,
      // and getBoundingClientRect would include the inactive slides' scale.
      setStride(parseFloat(getComputedStyle(slide).width) + gap);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    // A slide can change size on its own (styles or fonts arriving after the first measure, which
    // leaves the viewport's width unchanged), so watch one too.
    if (track.firstElementChild) observer.observe(track.firstElementChild);
    return () => observer.disconnect();
  }, []);

  const settle = useCallback(
    (target: number) => {
      const to = -target * stride;
      const rewind = rewindRef.current;
      rewindRef.current = false;
      // Read the preference now as well: useReducedMotion() can still say "no" on the first render,
      // which let the first move after load animate.
      const reduced = reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) x.set(to);
      else animate(x, to, rewind ? REWIND_TRANSITION : SLIDE_TRANSITION);
    },
    [reduceMotion, stride, x],
  );

  useEffect(() => {
    settle(active);
  }, [active, settle]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      document.documentElement.removeAttribute("data-dialog-open");
      // The native dialog restores focus to the opener; follow the viewer to the screen last shown.
      const last = indexRef.current;
      setActive(last);
      window.requestAnimationFrame(() => slideRefs.current[last]?.focus({ preventScroll: true }));
    };
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      document.documentElement.removeAttribute("data-dialog-open");
    };
  }, []);

  const goTo = (next: number) => setActive(Math.min(count - 1, Math.max(0, next)));

  function startOver() {
    rewindRef.current = true;
    setActive(0);
  }

  function open(next: number) {
    const dialog = dialogRef.current;
    setIndex(next);
    if (!dialog || dialog.open) return;
    document.documentElement.setAttribute("data-dialog-open", "true");
    dialog.showModal();
    // Focus the viewer itself, not Close: a focused Close button would light up its keyboard ring
    // as soon as the arrow keys are used (user report). Tab still reaches Previous, Next and Close.
    focusViewer();
  }

  function focusViewer() {
    dialogRef.current?.focus({ preventScroll: true });
  }

  function handleSlideClick(slide: number) {
    if (draggedRef.current) return;
    if (slide === active) open(slide);
    else goTo(slide);
  }

  function handleDragEnd(_event: unknown, info: PanInfo) {
    // A drag must never count as a click on the slide under the pointer.
    window.setTimeout(() => {
      draggedRef.current = false;
    }, 0);
    const { offset, velocity } = info;
    let next = active;
    if (offset.x < -DRAG_DISTANCE || velocity.x < -DRAG_VELOCITY) next = active + 1;
    else if (offset.x > DRAG_DISTANCE || velocity.x > DRAG_VELOCITY) next = active - 1;
    // A long drag can travel several screens: land on the nearest one in the drag's direction.
    if (stride && next !== active) {
      const nearest = Math.round(-x.get() / stride);
      next = next > active ? Math.max(next, nearest) : Math.min(next, nearest);
    }
    next = Math.min(count - 1, Math.max(0, next));
    if (next === active) settle(active);
    else setActive(next);
  }

  function handleCarouselKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(active + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(active - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      if (active > 0) startOver();
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(count - 1);
    }
  }

  // The viewer stops at the ends like the carousel (no silent wrap); its last screen offers "Start over".
  function viewerStep(delta: number) {
    setIndex((value) => Math.min(count - 1, Math.max(0, value + delta)));
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    // Typing in the address bar: its arrow keys move the caret, not the screens.
    if (event.target instanceof HTMLInputElement) return;
    // The keys drive the viewer as a whole, so they hand focus back to it: a button clicked earlier
    // never shows its focus ring just because the arrows are used now.
    if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) focusViewer();
    if (event.key === "ArrowRight") {
      event.preventDefault();
      viewerStep(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      viewerStep(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setIndex(count - 1);
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") swipeStart.current = event.clientX;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (swipeStart.current === null) return;
    const distance = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (distance <= -SWIPE_DISTANCE) viewerStep(1);
    else if (distance >= SWIPE_DISTANCE) viewerStep(-1);
  }

  return (
    <>
      <div
        className="case-carousel"
        role="region"
        aria-roledescription="carousel"
        aria-label="Product screens"
        tabIndex={0}
        data-reveal="media"
        data-line-reveal="off"
        onKeyDown={handleCarouselKeyDown}
      >
        <div ref={viewportRef} className="case-carousel-viewport">
          <motion.div
            ref={trackRef}
            className="case-carousel-track"
            style={{ x }}
            drag={count > 1 ? "x" : false}
            dragConstraints={{ left: -(count - 1) * stride, right: 0 }}
            dragElastic={0.12}
            dragMomentum={false}
            onDragStart={() => {
              draggedRef.current = true;
            }}
            onDragEnd={handleDragEnd}
          >
            {shots.map((shot, i) => {
              const isActive = i === active;
              return (
                <figure
                  key={shot.src}
                  className="case-slide"
                  data-active={isActive ? "true" : undefined}
                  // Which side a peek is on, so its hover nudges toward the centre.
                  data-side={isActive ? undefined : i < active ? "prev" : "next"}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} of ${count}`}
                >
                  <button
                    ref={(element) => {
                      slideRefs.current[i] = element;
                    }}
                    type="button"
                    className="case-shot-frame"
                    tabIndex={isActive ? 0 : -1}
                    aria-haspopup={isActive ? "dialog" : undefined}
                    aria-label={isActive ? `View full screenshot: ${shot.caption}` : `Show screen ${i + 1}: ${shot.caption}`}
                    onClick={() => handleSlideClick(i)}
                  >
                    <span className="case-shot-chrome" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                    <Image
                      src={shot.src}
                      alt=""
                      width={shot.width}
                      height={shot.height}
                      sizes="(max-width: 680px) 86vw, min(76vw, 1240px)"
                      // The screens beside the centred one load early, so a move never shows a blank frame.
                      loading={Math.abs(i - active) <= 1 ? "eager" : "lazy"}
                      draggable={false}
                    />
                    <span className="case-shot-hint" aria-hidden="true">Expand <ArrowUpRightIcon /></span>
                  </button>
                </figure>
              );
            })}
          </motion.div>
        </div>

        <div className="case-carousel-bar">
          <div className="case-carousel-text" aria-live="polite">
            <p className="case-carousel-meta">
              <span className="case-carousel-count">
                {active + 1}
                <span aria-hidden="true"> / </span>
                <span className="visually-hidden"> of </span>
                {count}
              </span>
              <span className="case-carousel-step">{shown?.step}</span>
            </p>
            <p className="case-carousel-caption">{shown?.caption}</p>
          </div>
          <div className="case-carousel-nav">
            <button
              type="button"
              className="case-gallery-arrow"
              aria-label="Previous screen"
              disabled={active === 0}
              onClick={() => goTo(active - 1)}
            >
              <ArrowRightIcon className="case-gallery-arrow-back" />
            </button>
            {/* One button, so keyboard focus stays on it when it turns into "Start over" on the last screen. */}
            {active === count - 1 ? (
              <button type="button" className="case-gallery-arrow case-carousel-restart" onClick={startOver}>
                <RestartIcon /> Start over
              </button>
            ) : (
              <button type="button" className="case-gallery-arrow" aria-label="Next screen" onClick={() => goTo(active + 1)}>
                <ArrowRightIcon />
              </button>
            )}
          </div>
        </div>

      </div>

      <dialog
        ref={dialogRef}
        className="cert-dialog case-gallery-dialog"
        data-wide="true"
        aria-labelledby={captionId}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
      >
        <BrowserWindow
          tabs={shots.map((shot) => shot.label ?? shot.step)}
          activeTab={index}
          onSelectTab={(next) => {
            setIndex(next);
            focusViewer();
          }}
          tabsLabel="Screens"
          tabLabel={(i) => `Screen ${i + 1} of ${count}: ${shots[i].label ?? shots[i].step}`}
          tabIcon="image"
          tabThumbs={shots}
          closableTabs
          address={current?.caption ?? ""}
          back={{
            label: "Previous screen",
            onClick:
              index > 0
                ? () => {
                    // Reaching the first screen disables this button; keep focus inside the viewer.
                    if (index === 1) focusViewer();
                    viewerStep(-1);
                  }
                : undefined,
          }}
          forward={{
            label: "Next screen",
            onClick:
              index < count - 1
                ? () => {
                    if (index === count - 2) focusViewer();
                    viewerStep(1);
                  }
                : undefined,
          }}
          reload={{ label: "Start over", onClick: () => setIndex(0) }}
          onRefresh={() => setRefreshes((value) => value + 1)}
          onClose={() => dialogRef.current?.close()}
          // The carousel's centre slot: the viewer's screen lands there as it closes.
          getOrigin={() => slideRefs.current[active] ?? null}
          loadKey={current?.src ?? ""}
          pageProps={{ onPointerDown: handlePointerDown, onPointerUp: handlePointerUp, className: "case-gallery-stage" }}
        >
          {current ? (
            <Image
              key={`${current.src}-${refreshes}`}
              className="cert-dialog-image"
              src={current.src}
              alt={current.alt}
              width={current.width}
              height={current.height}
              sizes="(max-width: 1600px) 94vw, 1500px"
              draggable={false}
            />
          ) : null}
          <p id={captionId} className="visually-hidden" aria-live="polite">
            {index + 1} of {count}, {current?.step}: {current?.caption}
          </p>
        </BrowserWindow>
      </dialog>
    </>
  );
}
