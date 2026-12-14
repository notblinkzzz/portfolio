import type { Metadata } from "next";
import Link from "next/link";
import { CertificationViewer } from "@/components/CertificationViewer";
import { HeroRain } from "@/components/HeroRain";
import { PageIntro } from "@/components/PageIntro";
import { WordCascade } from "@/components/WordCascade";
import { featuredProject } from "@/content/projects";
import { siteProfile } from "@/content/site";
import { ArrowRightIcon } from "@/components/Icon";

export const metadata: Metadata = {
  title: "Credentials",
  description: `Education and industry certifications for ${siteProfile.name}.`,
};

export default function CredentialsPage() {
  const education = siteProfile.education;
  const certifications = siteProfile.certifications;

  return (
    <>
      <PageIntro
        fill
        title="Always learning. Always building."
        description="Where I'm studying, and the certifications I've earned along the way."
      >
        <HeroRain />
      </PageIntro>
      <section id="education" className="credential-section section-rule" aria-labelledby="education-title">
        <p className="micro-label">Education</p>
        <div>
          <WordCascade id="education-title" lines={[education.institution]} />
          <p className="credential-program">
            {education.program}, specializing in {education.specialization}.
          </p>
          <dl className="credential-facts">
            <div><dt>Expected graduation</dt><dd>{education.expectedGraduation}</dd></div>
          </dl>
        </div>
      </section>
      {certifications.length ? (
        <section className="credential-section section-rule" aria-labelledby="certifications-title">
          <div className="cert-aside">
            <p className="micro-label">Certifications</p>
            <WordCascade id="certifications-title" lines={["Certified and", "verifiable."]} />
            <p className="cert-intro">
              Codes can be checked at{" "}
              {/* Keeps the full stop on the link's line; the hidden label would otherwise allow a break. */}
              <span className="cert-intro-link">
                <a href="https://verify.certiport.com" target="_blank" rel="noopener noreferrer">
                  verify.certiport.com<span className="visually-hidden"> (opens in a new tab)</span>
                </a>
                .
              </span>{" "}
              <span className="cert-intro-next">Select a certificate to view it in full.</span>
            </p>
          </div>
          <ol className="cert-list">
            {certifications.map((cert) => (
              <li key={cert.id} className="cert-item" data-testid="certification">
                <div className="cert-body">
                  <h3 className="cert-title">{cert.title}</h3>
                  <p className="cert-meta">
                    <span>{cert.issuer}</span>
                    <span aria-hidden="true"> · </span>
                    <time dateTime={cert.issued}>{cert.issuedLabel}</time>
                  </p>
                </div>
                <p className="cert-verify">
                  <span className="cert-verify-label visually-hidden">Verification code </span>
                  <a href={cert.verificationUrl} target="_blank" rel="noopener noreferrer" className="cert-code">
                    {cert.verificationCode}
                    <span className="visually-hidden">, verify at Certiport (opens in a new tab)</span>
                  </a>
                </p>
                <CertificationViewer title={cert.title} image={cert.image} />
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="credential-note section-rule">
          <p className="micro-label">Certifications</p>
          <p>Certifications will be listed here once published.</p>
        </section>
      )}
      {/* Links the certificates to the work they back up (restored 2026-12-14, Credentials only). */}
      <section className="inline-cta">
        <p>Want to see how I apply this?</p>
        <Link className="text-link" href={`/projects/${featuredProject.slug}`}>View my capstone <span className="nowrap">project <ArrowRightIcon /></span></Link>
      </section>
    </>
  );
}
