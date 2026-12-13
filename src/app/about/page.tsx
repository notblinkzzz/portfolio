import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { CvStrip } from "@/components/CvStrip";
import { GravityHold } from "@/components/GravityHold";
import { PageIntro, type PageIntroFact } from "@/components/PageIntro";
import { TechStack } from "@/components/TechStack";
import { WordCascade } from "@/components/WordCascade";
import { featuredProject } from "@/content/projects";
import { siteProfile } from "@/content/site";
import { ArrowRightIcon } from "@/components/Icon";

export const metadata: Metadata = {
  title: "About",
  description: `Background, skills, and education for ${siteProfile.name}.`,
};

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

function countWord(count: number) {
  return NUMBER_WORDS[count] ?? String(count);
}

/**
 * A phrase recruiters should catch: a hand-drawn line draws under it once its words have revealed (CSS only).
 * `delay` and `duration` are in ms, counted from that reveal. The three draw one at a time, with the
 * duration following the phrase's length so the pen keeps one steady speed. `stroke` picks one of three
 * hand-drawn shapes, so each phrase gets its own mark.
 */
function KeyPhrase({ stroke, delay, duration, children }: { stroke: 1 | 2 | 3; delay: number; duration: number; children: ReactNode }) {
  return (
    <span className="key-phrase" data-stroke={stroke} style={{ "--key-delay": `${delay}ms`, "--key-duration": `${duration}ms` } as CSSProperties}>
      {children}
    </span>
  );
}

export default function AboutPage() {
  const certificationCount = countWord(siteProfile.certifications.length);
  const facts: PageIntroFact[] = [
    { label: "Graduating", value: siteProfile.education.expectedGraduation },
    { label: "Certifications", value: "View all", href: "/credentials" },
    ...(siteProfile.cvHref ? [{ label: "CV", value: "Download PDF", href: siteProfile.cvHref, download: true }] : []),
  ];

  return (
    <>
      <PageIntro
        fill
        cueHref="#background"
        title="Hi, I'm Jamie."
        description={
          <>
            I&apos;m a <KeyPhrase stroke={1} delay={1000} duration={500}>full-stack developer</KeyPhrase> in Metro Manila, finishing my BS in Information Technology at FEU Institute of Technology, specializing in Web and Mobile Application. With{" "}
            <KeyPhrase stroke={2} delay={1700} duration={700}>{certificationCount} industry certifications</KeyPhrase> across networking, cybersecurity, cloud, AI, and project management, I&apos;m looking for an{" "}
            <KeyPhrase stroke={3} delay={2600} duration={350}>internship</KeyPhrase> where I can build real products alongside an experienced team.
          </>
        }
        facts={facts}
      >
        <GravityHold />
      </PageIntro>

      <section id="background" className="about-grid section-rule" aria-labelledby="background-title">
        <div>
          <p className="micro-label">Background</p>
          <WordCascade id="background-title" lines={["Building the work,", "leading the team."]} delay="1" />
        </div>
        <div className="reading-column">
          <p>On Tourly Yours, our capstone project for Jazgot Tour Services, I built the complete React web app and the Laravel backend behind it: the shared REST API, authentication, dashboards, admin tools, and the AI itinerary workflow.</p>
          <p>Outside the codebase, I&apos;m the Technicals Committee Head for TICAP (Technology Innovation in Capstone Project) for school year 2026–2027. I lead a 10-member technical team that handles audiovisual setup, multimedia systems, and live troubleshooting for webinars, seminars, and organizational events, including a webinar attended by more than 400 participants.</p>
        </div>
      </section>

      <section className="skills-section section-rule" aria-labelledby="skills-title">
        <div>
          <p className="micro-label">Skills</p>
          <WordCascade id="skills-title" lines={["Tools I", "work with"]} delay="1" />
        </div>
        <TechStack groups={siteProfile.skills} variant="list" />
      </section>

      <section className="cv-section section-rule" aria-labelledby="cv-title">
        <CvStrip cvHref={siteProfile.cvHref} />
      </section>

      <section className="inline-cta">
        <p>Want the full project story?</p>
        <Link className="text-link" href={`/projects/${featuredProject.slug}`}>View my capstone project <ArrowRightIcon /></Link>
      </section>
    </>
  );
}
