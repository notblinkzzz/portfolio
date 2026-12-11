import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { CopyEmailButton } from "@/components/CopyEmailButton";
import { ScrollCue } from "@/components/ScrollCue";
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
          {siteProfile.email ? (
            <CopyEmailButton email={siteProfile.email} label={siteProfile.email} className="contact-email-copy" icon inlineIcon />
          ) : (
            <p>Email address pending.</p>
          )}
        </div>
        <ScrollCue href="#contact-form" />
      </header>
      <section id="contact-form" className="contact-form-section section-rule" aria-labelledby="contact-form-title">
        <div>
          <WordCascade id="contact-form-title" lines={["Or send", "a message."]} delay="1" />
        </div>
        <ContactForm email={siteProfile.email} />
      </section>
    </>
  );
}
