"use client";

import Image from "next/image";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { CloseIcon } from "@/components/Icon";

interface ImageViewerProps {
  /** Names the dialog. */
  title: string;
  image: { src: string; width: number; height: number; alt: string };
  /** Accessible name of the thumbnail button. */
  triggerLabel: string;
  triggerClassName: string;
  /** Sizes for the thumbnail image; unused when `trigger` replaces it. */
  thumbSizes?: string;
  /** Replaces the thumbnail with custom button content (e.g. a "View ↗" text button). */
  trigger?: ReactNode;
  /** Optional cue rendered inside the thumbnail (e.g. "View ↗"). */
  hint?: ReactNode;
  /** Draws a minimal browser-window bar above the thumbnail. */
  chrome?: boolean;
  /** Wider dialog for landscape screenshots. */
  wide?: boolean;
}

/**
 * Thumbnail button plus a native modal <dialog> showing the full image on the page.
 * showModal() provides focus containment, Escape-to-close and focus return.
 */
export function ImageViewer({ title, image, triggerLabel, triggerClassName, thumbSizes, trigger, hint, chrome, wide }: ImageViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const unlock = () => document.documentElement.removeAttribute("data-dialog-open");
    dialog.addEventListener("close", unlock);
    return () => {
      dialog.removeEventListener("close", unlock);
      unlock();
    };
  }, []);

  function open() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    document.documentElement.setAttribute("data-dialog-open", "true");
    dialog.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  function handleDialogClick(event: React.MouseEvent<HTMLDialogElement>) {
    // Clicks on the ::backdrop are reported on the dialog element itself.
    if (event.target === event.currentTarget) close();
  }

  return (
    <>
      <button type="button" className={triggerClassName} onClick={open} aria-haspopup="dialog" aria-label={triggerLabel}>
        {trigger ?? (
          <>
            {chrome ? (
              <span className="case-shot-chrome" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            ) : null}
            <Image src={image.src} alt="" width={image.width} height={image.height} sizes={thumbSizes} />
            {hint}
          </>
        )}
      </button>
      <dialog
        ref={dialogRef}
        className="cert-dialog"
        data-wide={wide ? "true" : undefined}
        aria-labelledby={titleId}
        onClick={handleDialogClick}
      >
        <div className="cert-dialog-panel">
          <div className="cert-dialog-bar">
            <p id={titleId} className="cert-dialog-title">{title}</p>
            <button type="button" className="cert-dialog-close text-button" onClick={close} autoFocus>
              Close <CloseIcon />
            </button>
          </div>
          <Image
            className="cert-dialog-image"
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes={wide ? "(max-width: 1600px) 94vw, 1500px" : "(max-width: 1200px) 92vw, 1100px"}
          />
        </div>
      </dialog>
    </>
  );
}
