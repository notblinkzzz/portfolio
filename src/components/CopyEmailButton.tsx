"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CopyCheckIcon } from "@/components/Icon";

interface CopyEmailButtonProps {
  email: string;
  label?: string;
  className?: string;
  /** Shows a copy icon after the label; it turns into a check mark once copied. */
  icon?: boolean;
  /** Puts the icon inside the text, glued to the last word, so it follows a wrapped address. */
  inlineIcon?: boolean;
}

const FEEDBACK_MS = 1600;

/** Lets a long address wrap cleanly before "@" instead of mid-word; `tail` never wraps away from the end. */
function withBreakBeforeAt(text: string, tail?: ReactNode): ReactNode {
  const at = text.indexOf("@");
  const end = tail ? <span className="copy-email-tail">{text.slice(Math.max(at, 0))}{tail}</span> : text.slice(Math.max(at, 0));
  if (at <= 0) return tail ? end : text;
  return (
    <>
      {text.slice(0, at)}
      <wbr />
      {end}
    </>
  );
}

/**
 * Copies the email address on click. The label stays put; the copy icon turns into a check and a
 * small "Copied" tag fades in beside it for a moment (user decision, 2026-12-12).
 * Every email reference on the site uses this instead of a mailto: link (user decision).
 */
export function CopyEmailButton({ email, label = "Email", className, icon, inlineIcon }: CopyEmailButtonProps) {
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

  // One icon for both states, so the copy glyph can morph into the check (CSS, keyed on data-state).
  const glyph = icon ? <CopyCheckIcon /> : null;
  // Positioned just after the icon (or the label), so it never widens the button.
  const tag = <span className="copy-email-tag" aria-hidden="true">Copied</span>;
  const inline = icon && inlineIcon;

  return (
    <button
      type="button"
      className={className ? `copy-email ${className}` : "copy-email"}
      data-state={state}
      // Revealed whole with its line (lineReveal.ts); its text is never split.
      data-line-unit=""
      onClick={() => void copy()}
      aria-label={`Copy email address ${email}`}
      title="Copy email address"
    >
      {/* The hidden sizer keeps the button at the label's width if a failed copy shows the address. */}
      <span className="copy-email-face" aria-hidden="true">
        <span className="copy-email-text">
          {withBreakBeforeAt(state === "failed" ? email : label, inline ? <span className="copy-email-mark">{glyph}{tag}</span> : undefined)}
        </span>
        <span className="copy-email-sizer">{withBreakBeforeAt(label, inline ? <span className="copy-email-mark">{glyph}</span> : undefined)}</span>
      </span>
      {inline ? null : (
        <span className="copy-email-end">
          {glyph}
          {tag}
        </span>
      )}
      <span className="visually-hidden" role="status" aria-live="polite">
        {state === "copied" ? "Email address copied." : state === "failed" ? `Copy failed. The address is ${email}.` : ""}
      </span>
    </button>
  );
}
