"use client";

import { useState } from "react";
import { ArrowUpRightIcon } from "@/components/Icon";

type ContactStatus = "idle" | "submitting" | "success" | "error";

interface ContactFormProps {
  email?: string;
}

export function ContactForm({ email }: ContactFormProps) {
  const formId = process.env.NEXT_PUBLIC_FORMSPREE_FORM_ID;
  const configured = Boolean(formId);
  const [status, setStatus] = useState<ContactStatus>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formId || status === "submitting") return;

    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    setStatus("submitting");
    setMessage("Sending your message…");

    try {
      const response = await fetch(`https://formspree.io/f/${formId}`, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form),
      });

      if (!response.ok) throw new Error("Provider rejected the submission");
      setStatus("success");
      setMessage("Thanks, your message is on its way. I'll get back to you soon.");
      form.reset();
    } catch {
      setStatus("error");
      setMessage(
        email
          ? `Something went wrong sending your message. Please email me at ${email} instead.`
          : "Something went wrong sending your message. Please try again later.",
      );
    }
  }

  return (
    <div className="contact-form-wrap" data-line-reveal="off">
      {/* suppressHydrationWarning: Chrome on iOS stamps __gcruniqueid attributes on the form and its fields
          for autofill before React hydrates. It only skips attribute checks on these elements. */}
      <form className="contact-form" onSubmit={handleSubmit} aria-describedby="form-privacy form-status" suppressHydrationWarning>
        <div className="form-field">
          <label htmlFor="name">Name</label>
          <input id="name" name="name" type="text" autoComplete="name" required disabled={!configured} suppressHydrationWarning />
        </div>
        <div className="form-field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required disabled={!configured} suppressHydrationWarning />
        </div>
        <div className="form-field form-field-wide">
          <label htmlFor="message">Message</label>
          <textarea id="message" name="message" rows={5} required minLength={10} disabled={!configured} suppressHydrationWarning />
        </div>
        <div className="honeypot" aria-hidden="true">
          <label htmlFor="company-website">Leave this field empty</label>
          <input id="company-website" name="_gotcha" type="text" tabIndex={-1} autoComplete="off" suppressHydrationWarning />
        </div>
        <div className="form-submit-row">
          <button className="button button-invert" type="submit" disabled={!configured || status === "submitting"} suppressHydrationWarning>
            {status === "submitting" ? "Sending…" : "Send message"}
            <ArrowUpRightIcon />
          </button>
          {!configured ? <p className="form-pending">The form is coming soon.</p> : null}
        </div>
      </form>
      <p id="form-status" className="form-status" data-status={status} aria-live="polite">{message}</p>
      <p id="form-privacy" className="privacy-note">
        {configured
          ? "Formspree processes your name, email, and message so I can reply."
          : "Once the form is live, Formspree will process your name, email, and message so I can reply."}
      </p>
    </div>
  );
}
