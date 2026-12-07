import type { Metadata } from "next";
import Link from "next/link";
import { CvPaperStack } from "@/components/CvPaperStack";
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
        description={`I'm a full-stack developer in Metro Manila, finishing my BS in Information Technology at FEU Institute of Technology, specializing in Web and Mobile Application. With ${certificationCount} industry certifications across networking, cybersecurity, cloud, AI, and project management, I'm looking for an internship where I can build real products alongside an experienced team.`}
        facts={facts}
      />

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
        <CvPaperStack cvHref={siteProfile.cvHref} />
      </section>

      <section className="inline-cta">
        <p>Want the full project story?</p>
        <Link className="text-link" href={`/projects/${featuredProject.slug}`}>View my capstone project <ArrowRightIcon /></Link>
      </section>
    </>
  );
}
