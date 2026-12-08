"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface CopyEmailButtonProps {
  email: string;
  label?: string;
  className?: string;
  /** Optional trailing icon, e.g. a copy glyph, to signal that clicking copies. */
  icon?: ReactNode;
}

const FEEDBACK_MS = 1600;

/** Lets a long address wrap cleanly before "@" instead of mid-word. */
function withBreakBeforeAt(text: string): ReactNode {
  const at = text.indexOf("@");
  if (at <= 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <wbr />
      {text.slice(at)}
    </>
  );
}

/**
 * Copies the email address on click and briefly shows "Copied!" in place of the label.
 * Every email reference on the site uses this instead of a mailto: link (user decision).
 */
export function CopyEmailButton({ email, label = "Email", className, icon }: CopyEmailButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  async function copy() {
    let copied = false;
    try {
      await navigator.clipboard.writeText(email);
      copied = true;
    } catch {
      // Older browsers or insecure contexts: fall back to a temporary text selection.
      const field = document.createElement("textarea");
      field.value = email;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      field.remove();
    }

    setState(copied ? "copied" : "failed");
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setState("idle"), FEEDBACK_MS);
  }

  return (
    <button
      type="button"
      className={className ? `copy-email ${className}` : "copy-email"}
      data-state={state}
      // Revealed whole with its line (lineReveal.ts); its text is never split, so "Copied!" still swaps in.
      data-line-unit=""
      onClick={() => void copy()}
      aria-label={`Copy email address ${email}`}
      title="Copy email address"
    >
      {/* The hidden sizer keeps the button at the label's width while "Copied!" shows. */}
      <span className="copy-email-face" aria-hidden="true">
        <span className="copy-email-text">
          {state === "copied" ? "Copied!" : withBreakBeforeAt(state === "failed" ? email : label)}
        </span>
        <span className="copy-email-sizer">{withBreakBeforeAt(label)}</span>
      </span>
      {icon}
      <span className="visually-hidden" role="status" aria-live="polite">
        {state === "copied" ? "Email address copied." : state === "failed" ? `Copy failed. The address is ${email}.` : ""}
      </span>
    </button>
  );
}
