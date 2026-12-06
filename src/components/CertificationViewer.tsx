"use client";

import Image from "next/image";
import { useEffect, useId, useRef } from "react";
import { ArrowUpRightIcon, CloseIcon } from "@/components/Icon";

interface CertificationViewerProps {
  title: string;
  image: { src: string; width: number; height: number; alt: string };
}

/**
 * Thumbnail trigger plus a native modal <dialog> for the full certificate.
 * showModal() provides focus containment, Escape-to-close, and focus return.
 */
export function CertificationViewer({ title, image }: CertificationViewerProps) {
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
      <button
        type="button"
        className="cert-thumb"
        onClick={open}
        aria-haspopup="dialog"
        aria-label={`View certificate: ${title}`}
      >
        <Image src={image.src} alt="" width={image.width} height={image.height} sizes="(max-width: 900px) 92vw, 160px" />
        <span className="cert-thumb-hint" aria-hidden="true">View <ArrowUpRightIcon /></span>
      </button>
      <dialog
        ref={dialogRef}
        className="cert-dialog"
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
            sizes="(max-width: 1200px) 92vw, 1100px"
          />
        </div>
      </dialog>
    </>
  );
}
