import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CertificationViewer } from "@/components/CertificationViewer";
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
        title="Always learning. Always building."
        description="Where I'm studying, and the certifications I've earned along the way."
      />
      <section className="credential-section section-rule" aria-labelledby="education-title">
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
          <p className="micro-label">Certifications</p>
          <div>
            <WordCascade id="certifications-title" lines={["Certified and", "verifiable."]} />
            <p className="cert-intro">
              Codes can be checked at{" "}
              <a className="text-link" href="https://verify.certiport.com" target="_blank" rel="noopener noreferrer">
                verify.certiport.com<span className="visually-hidden"> (opens in a new tab)</span>
              </a>
              . Select a certificate to view it in full.
            </p>
            <ol className="cert-list">
              {certifications.map((cert) => (
                <li key={cert.id} className="cert-item" data-testid="certification">
                  <span className="cert-logo-chip">
                    <Image
                      src={cert.issuerLogo.src}
                      alt={cert.issuerLogo.alt}
                      width={cert.issuerLogo.width}
                      height={cert.issuerLogo.height}
                    />
                  </span>
                  <div className="cert-body">
                    <h3 className="cert-title">{cert.title}</h3>
                    <p className="cert-meta">
                      <span>{cert.issuer}</span>
                      <span aria-hidden="true"> · </span>
                      <time dateTime={cert.issued}>{cert.issuedLabel}</time>
                    </p>
                    <p className="cert-verify">
                      <span className="cert-verify-label">Verification code</span>{" "}
                      <a href={cert.verificationUrl} target="_blank" rel="noopener noreferrer" className="cert-code">
                        {cert.verificationCode}
                        <span className="visually-hidden"> — verify at Certiport (opens in a new tab)</span>
                      </a>
                    </p>
                  </div>
                  <CertificationViewer title={cert.title} image={cert.image} />
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : (
        <section className="credential-note section-rule">
          <p className="micro-label">Certifications</p>
          <p>Certifications will be listed here once published.</p>
        </section>
      )}
      <section className="inline-cta">
        <p>Want to see how I apply this?</p>
        <Link className="text-link" href={`/projects/${featuredProject.slug}`}>View my capstone project <ArrowRightIcon /></Link>
      </section>
    </>
  );
}
