"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BrowserWindow } from "@/components/BrowserWindow";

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
  /** The description in the viewer's address bar (as a slug). Defaults to the image's alt text. */
  address?: string;
}

/**
 * Thumbnail button plus a native modal <dialog> showing the full image on the page, framed as a browser
 * window (BrowserWindow). showModal() provides focus containment, Escape-to-close and focus return.
 */
export function ImageViewer({
  title,
  image,
  triggerLabel,
  triggerClassName,
  thumbSizes,
  trigger,
  hint,
  chrome,
  wide,
  address,
}: ImageViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  /** Reload remounts the image, so it loads (and fades) in again. */
  const [reloads, setReloads] = useState(0);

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
      <button ref={triggerRef} type="button" className={triggerClassName} onClick={open} aria-haspopup="dialog" aria-label={triggerLabel}>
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
        <BrowserWindow
          tabs={[title]}
          tabIcon="image"
          titleId={titleId}
          address={address ?? image.alt}
          reload={{ label: "Reload image", onClick: () => setReloads((value) => value + 1) }}
          onRefresh={() => setReloads((value) => value + 1)}
          onClose={close}
          getOrigin={() => triggerRef.current}
          loadKey={String(reloads)}
          closeAutoFocus
        >
          <Image
            key={reloads}
            className="cert-dialog-image"
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes={wide ? "(max-width: 1600px) 94vw, 1500px" : "(max-width: 1200px) 92vw, 1100px"}
          />
        </BrowserWindow>
      </dialog>
    </>
  );
}
