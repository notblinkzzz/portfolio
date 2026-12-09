"use client";

import Image from "next/image";
import Link from "next/link";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  type PanInfo,
} from "motion/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { ArrowUpRightIcon } from "@/components/Icon";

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
 * - Dots are real buttons (with Left/Right arrow keys) that switch screens.
 * - Autoplays every 3.2s whenever the card is mostly in view (all devices), pausing while hovered.
 *   Each dot is a progress segment; the active one fills over the interval while playing.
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
  const stageRef = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const draggedRef = useRef(false);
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

  const playing = count > 1 && inView && !manual && !hovering;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActive((current) => (current + 1) % count);
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [playing, count]);

  function choose(index: number) {
    setManual(true);
    goTo(index, index >= active ? 1 : -1);
  }

  function handleDotKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    setManual(true);
    const dir = event.key === "ArrowRight" ? 1 : -1;
    const next = goTo(active + dir, dir);
    dotRefs.current[next]?.focus();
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
              <span>View <span className="project-preview-action-long">capstone </span>project</span> <span className="project-preview-action-icon" aria-hidden="true"><ArrowUpRightIcon /></span>
            </span>
          </Link>

          {count > 1 ? (
            <div className="project-preview-controls" role="group" aria-label="Choose a screen to preview">
              <span className="project-preview-label" aria-live={manual ? "polite" : "off"}>
                <span className="project-preview-count">
                  {String(active + 1).padStart(2, "0")}
                  <span aria-hidden="true">/</span>
                  <span className="visually-hidden"> of </span>
                  {String(count).padStart(2, "0")}
                </span>
                <span className="project-preview-name">{current?.label}</span>
              </span>
              <span className="project-preview-dots">
                {slides.map((slide, index) => (
                  <button
                    key={slide.src}
                    ref={(element) => {
                      dotRefs.current[index] = element;
                    }}
                    type="button"
                    className="project-preview-dot"
                    aria-label={`Show ${slide.label}`}
                    aria-pressed={index === active}
                    tabIndex={index === active ? 0 : -1}
                    onClick={() => choose(index)}
                    onKeyDown={handleDotKeyDown}
                  >
                    <span aria-hidden="true" />
                  </button>
                ))}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </MotionConfig>
  );
}
