import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { CopyEmailButton } from "@/components/CopyEmailButton";
import { WordCascade } from "@/components/WordCascade";
import { siteProfile } from "@/content/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `Contact ${siteProfile.name} about internships, opportunities, and collaborations.`,
};

export default function ContactPage() {
  return (
    <>
      <header className="contact-hero">
        <h1>Got an opportunity in mind?<br />Let&apos;s talk it through.</h1>
        <div className="contact-email-row">
          <p className="micro-label contact-email-label">
            Email · <span className="hint-pointer">click</span>
            <span className="hint-touch">tap</span> to copy
          </p>
          {siteProfile.email ? (
            <CopyEmailButton email={siteProfile.email} label={siteProfile.email} className="contact-email-copy" />
          ) : (
            <p>Email address pending.</p>
          )}
        </div>
      </header>
      <section className="contact-form-section section-rule" aria-labelledby="contact-form-title">
        <div>
          <p className="micro-label">Message</p>
          <WordCascade id="contact-form-title" lines={["Or send", "a message."]} delay="1" />
        </div>
        <ContactForm email={siteProfile.email} />
      </section>
    </>
  );
}
