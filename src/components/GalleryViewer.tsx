"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowRightIcon, ArrowUpRightIcon, CloseIcon } from "@/components/Icon";

export interface GalleryShot {
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  step: string;
}

interface GalleryViewerProps {
  shots: GalleryShot[];
}

const SWIPE_DISTANCE = 50;

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * Journey gallery for the case study: screens grouped into one row per step, each a thumbnail
 * button. All of them share one native <dialog> with Previous/Next (buttons, Left/Right keys and
 * touch swipe) and a "03 / 10" counter. On close, focus returns to the thumbnail of the screen
 * that was last shown, not necessarily the one that opened the viewer.
 */
export function GalleryViewer({ shots }: GalleryViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const indexRef = useRef(0);
  const swipeStart = useRef<number | null>(null);
  const captionId = useId();
  const [index, setIndex] = useState(0);
  const count = shots.length;
  const current = shots[index];

  // Steps in first-seen order, each with the global index of its shots.
  const steps: Array<{ step: string; items: number[] }> = [];
  shots.forEach((shot, i) => {
    const group = steps.find((entry) => entry.step === shot.step);
    if (group) group.items.push(i);
    else steps.push({ step: shot.step, items: [i] });
  });

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      document.documentElement.removeAttribute("data-dialog-open");
      // The native dialog restores focus to the opener; move it to the screen last shown.
      window.requestAnimationFrame(() => thumbRefs.current[indexRef.current]?.focus());
    };
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      document.documentElement.removeAttribute("data-dialog-open");
    };
  }, []);

  function open(next: number) {
    const dialog = dialogRef.current;
    setIndex(next);
    if (!dialog || dialog.open) return;
    document.documentElement.setAttribute("data-dialog-open", "true");
    dialog.showModal();
  }

  function step(delta: number) {
    setIndex((value) => (value + delta + count) % count);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") swipeStart.current = event.clientX;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (swipeStart.current === null) return;
    const distance = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (distance <= -SWIPE_DISTANCE) step(1);
    else if (distance >= SWIPE_DISTANCE) step(-1);
  }

  return (
    <>
      <div className="case-journey">
        {steps.map((group, groupIndex) => (
          <div className="case-journey-row" data-count={group.items.length} data-reveal="media" key={group.step}>
            <p className="case-journey-step">
              <span>{pad(groupIndex + 1)}</span> {group.step}
            </p>
            <div className="case-journey-shots">
              {group.items.map((shotIndex) => {
                const shot = shots[shotIndex];
                return (
                  <figure className="case-shot" key={shot.src}>
                    <button
                      ref={(element) => {
                        thumbRefs.current[shotIndex] = element;
                      }}
                      type="button"
                      className="case-shot-frame"
                      onClick={() => open(shotIndex)}
                      aria-haspopup="dialog"
                      aria-label={`View full screenshot: ${shot.caption}`}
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
                        sizes={group.items.length > 1 ? "(max-width: 680px) 100vw, 40vw" : "(max-width: 680px) 100vw, 70vw"}
                      />
                      <span className="case-shot-hint" aria-hidden="true">Expand <ArrowUpRightIcon /></span>
                    </button>
                    <figcaption><span>{pad(shotIndex + 1)}</span><p>{shot.caption}</p></figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        className="cert-dialog case-gallery-dialog"
        data-wide="true"
        aria-labelledby={captionId}
        onKeyDown={handleKeyDown}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
      >
        <div className="cert-dialog-panel">
          <div className="cert-dialog-bar case-gallery-bar">
            <p className="cert-dialog-title case-gallery-title">
              <span className="case-gallery-count">{pad(index + 1)} / {pad(count)}</span>
              <span>{current?.step}</span>
            </p>
            <div className="case-gallery-nav">
              <button type="button" className="case-gallery-arrow" aria-label="Previous screen" onClick={() => step(-1)}>
                <ArrowRightIcon className="case-gallery-arrow-back" />
              </button>
              <button type="button" className="case-gallery-arrow" aria-label="Next screen" onClick={() => step(1)}>
                <ArrowRightIcon />
              </button>
              <button type="button" className="cert-dialog-close text-button" onClick={() => dialogRef.current?.close()} autoFocus>
                Close <CloseIcon />
              </button>
            </div>
          </div>
          {current ? (
            <div className="case-gallery-stage" onPointerDown={handlePointerDown} onPointerUp={handlePointerUp}>
              <Image
                key={current.src}
                className="cert-dialog-image"
                src={current.src}
                alt={current.alt}
                width={current.width}
                height={current.height}
                sizes="(max-width: 1600px) 94vw, 1500px"
                draggable={false}
              />
            </div>
          ) : null}
          <p id={captionId} className="case-gallery-caption" aria-live="polite">{current?.caption}</p>
        </div>
      </dialog>
    </>
  );
}
