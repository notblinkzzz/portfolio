"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  type PanInfo,
} from "motion/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/Icon";

export interface PreviewSlide {
  src: string;
  width: number;
  height: number;
  alt: string;
  label: string;
}

interface InteractiveProjectPreviewProps {
  href: string;
  ariaLabel: string;
  variant: "featured" | "index";
  slides: PreviewSlide[];
  sizes: string;
}

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";
const AUTOPLAY_INTERVAL_MS = 3200;
/** The next screens load this long after the card arrives, clear of its own reveal and well before autoplay. */
const PRELOAD_DELAY_MS = 600;
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 400;

// Full-width swipe: "next" enters from the right and pushes the current screen out to the
// left; going back reverses it. Both slides move together like one strip.
const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? "100%" : "-100%" }),
  center: { x: "0%" },
  exit: (direction: number) => ({ x: direction > 0 ? "-100%" : "100%" }),
};

const slideTransition = { x: { type: "tween", duration: 0.6, ease: [0.32, 0.72, 0, 1] } } as const;

/**
 * Screenshot carousel for the capstone preview.
 * - The image and CTA are one link to the capstone project page.
 * - Previous/Next arrow buttons (and Left/Right keys on them) switch screens; they wrap around.
 * - Autoplays every 3.2s whenever the card is mostly in view (all devices), pausing while hovered.
 *   It autoplays only while the Previous/Next controls are shown: where a layout hides them (the stacked
 *   /projects card, <=900px), nothing could pause or step it, so it stays put and only swipes
 *   (WCAG 2.2.2 Pause, Stop, Hide).
 *   The Next arrow fills over the interval while playing and nudges on each change (user decision, 2026-12-12).
 * - Any manual choice stops autoplay until the card leaves the viewport. Touch can swipe.
 * - Screens change with a swipe-style slide. By the user's decision (2026-12-06) the slide
 *   plays for everyone, including reduced-motion visitors (MotionConfig reducedMotion="never").
 */
export function InteractiveProjectPreview({ href, ariaLabel, variant, slides, sizes }: InteractiveProjectPreviewProps) {
  const [active, setActive] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hovering, setHovering] = useState(false);
  const [inView, setInView] = useState(false);
  const [manual, setManual] = useState(false);
  const [coarse, setCoarse] = useState(false);
  const [controlsShown, setControlsShown] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const draggedRef = useRef(false);
  /** Screens loaded ahead of their turn, kept so they stay decoded. */
  const preloadedRef = useRef(new Map<string, HTMLImageElement>());
  const count = slides.length;

  const goTo = useCallback(
    (index: number, dir: number) => {
      const next = (index + count) % count;
      setDirection(dir);
      setActive(next);
      return next;
    },
    [count],
  );

  // Pointer type is only known in the browser.
  useEffect(() => {
    const query = window.matchMedia(FINE_POINTER_QUERY);
    const update = () => setCoarse(!query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Whether CSS shows the Previous/Next controls in the current layout. A hidden element has no
  // client rects; the stage resizes whenever the layout crosses a breakpoint, so re-check then.
  useEffect(() => {
    const stage = stageRef.current;
    const controls = controlsRef.current;
    if (!stage || !controls) return;
    const update = () => setControlsShown(controls.getClientRects().length > 0);
    update();
    if (!("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [count]);

  // Autoplay only while the card is mostly visible, on every device.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || count < 2 || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // Several entries can arrive in one batch (e.g. the initial "outside" report plus
        // "inside" after a fast scroll); the last one is the current state.
        const latest = entries[entries.length - 1];
        setInView(latest.isIntersecting);
        if (!latest.isIntersecting) setManual(false);
      },
      { threshold: 0.6 },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, [count]);

  // Load and decode the screens on either side while the card is in view, so none arrives blank mid-swipe.
  useEffect(() => {
    if (!inView || count < 2) return;
    const preloaded = preloadedRef.current;
    const timer = window.setTimeout(() => {
      for (const offset of [1, -1]) {
        const { src } = slides[(active + offset + count) % count];
        if (preloaded.has(src)) continue;
        const { props } = getImageProps({ src, alt: "", fill: true, sizes });
        const image = new window.Image();
        if (props.sizes) image.sizes = props.sizes;
        if (props.srcSet) image.srcset = props.srcSet;
        image.src = props.src;
        preloaded.set(src, image);
        image.decode().catch(() => undefined);
      }
    }, PRELOAD_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [active, count, inView, sizes, slides]);

  const playing = count > 1 && controlsShown && inView && !manual && !hovering;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActive((current) => (current + 1) % count);
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [playing, count]);

  function step(dir: number) {
    setManual(true);
    goTo(active + dir, dir);
  }

  function handleStepKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  }

  function handleDragEnd(_event: unknown, info: PanInfo) {
    const { offset, velocity } = info;
    if (offset.x < -SWIPE_DISTANCE || velocity.x < -SWIPE_VELOCITY) {
      setManual(true);
      goTo(active + 1, 1);
    } else if (offset.x > SWIPE_DISTANCE || velocity.x > SWIPE_VELOCITY) {
      setManual(true);
      goTo(active - 1, -1);
    }
  }

  function handleLinkClick(event: MouseEvent<HTMLAnchorElement>) {
    // A swipe must never count as a tap on the link.
    if (draggedRef.current) {
      event.preventDefault();
      draggedRef.current = false;
    }
  }

  const current = slides[active];

  return (
    <MotionConfig reducedMotion="never">
      <div className="project-preview" data-variant={variant} data-reveal="media">
        <div
          ref={stageRef}
          className="project-preview-stage"
          data-playing={playing ? "true" : "false"}
          style={{ "--autoplay-ms": `${AUTOPLAY_INTERVAL_MS}ms` } as CSSProperties}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse" || event.pointerType === "pen") setHovering(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse" || event.pointerType === "pen") setHovering(false);
          }}
        >
          <Link
            href={href}
            className="project-preview-media"
            aria-label={ariaLabel}
            onClick={handleLinkClick}
            draggable={false}
          >
            <span className="project-preview-frame">
            {current ? (
              <AnimatePresence initial={false} custom={direction}>
                <motion.div
                  key={active}
                  className="project-preview-slide"
                  data-slide={active}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={slideTransition}
                  drag={coarse && count > 1 ? "x" : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  onDragStart={() => {
                    draggedRef.current = true;
                  }}
                  onDragEnd={handleDragEnd}
                >
                  <Image
                    className="project-preview-image"
                    src={current.src}
                    alt={current.alt}
                    fill
                    sizes={sizes}
                    draggable={false}
                  />
                </motion.div>
              </AnimatePresence>
            ) : (
              <span className="project-preview-fallback">Public preview unavailable</span>
            )}
            </span>
            <span className="project-preview-action">
              <span>View <span className="project-preview-action-long">capstone </span>project</span> <span className="project-preview-action-icon" aria-hidden="true"><ArrowRightIcon /></span>
            </span>
          </Link>

          {count > 1 ? (
            <div ref={controlsRef} className="project-preview-controls" role="group" aria-label="Choose a screen to preview">
              <button
                type="button"
                className="project-preview-step"
                aria-label="Previous screen"
                onClick={() => step(-1)}
                onKeyDown={handleStepKeyDown}
              >
                <ArrowLeftIcon />
              </button>
              <span className="project-preview-label" aria-live={manual ? "polite" : "off"}>
                <span className="project-preview-count">
                  {active + 1}
                  <span aria-hidden="true">/</span>
                  <span className="visually-hidden"> of </span>
                  {count}
                </span>
                <span className="project-preview-name">{current?.label}</span>
              </span>
              <button
                type="button"
                className="project-preview-step project-preview-step--next"
                aria-label="Next screen"
                onClick={() => step(1)}
                onKeyDown={handleStepKeyDown}
              >
                {/* Remounts on every screen change: the fill restarts in step with autoplay and the nudge replays. */}
                <span key={active} className="project-preview-next" aria-hidden="true">
                  <ArrowRightIcon className="project-preview-next-base" />
                  <ArrowRightIcon className="project-preview-next-fill" />
                </span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </MotionConfig>
  );
}
