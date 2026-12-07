import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingAsset } from "@/components/PendingAsset";
import { WordCascade } from "@/components/WordCascade";
import { getProject, projects } from "@/content/projects";
import { ArrowRightIcon } from "@/components/Icon";

interface ProjectPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return projects.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) return {};
  return { title: project.title, description: project.summary };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) notFound();
  const approvedScreenshots = project.screenshots.filter(({ approvedForPublicDisplay }) => approvedForPublicDisplay);
  const label = (index: number) => String(index + 1).padStart(2, "0");

  return (
    <article className="case-study">
      <header className="case-hero">
        <h1>{project.title}</h1>
        <div className="case-intro">
          <p className="case-summary">{project.summary}</p>
          <div className="case-role">
            <p className="micro-label">My role</p>
            <p>{project.role}</p>
          </div>
        </div>
        <div className="case-facts">
          <div><span>Team</span><p>{project.team}</p></div>
          <div><span>Period</span><p>{project.period}</p></div>
          <div><span>Status</span><p>{project.statusLabel}</p></div>
        </div>
      </header>

      {/* The product first: screens come straight after the intro. */}
      {approvedScreenshots.length ? (
        <section className="case-media-section section-rule" aria-labelledby="interface-title">
          <div className="case-media-heading case-section-head">
            <p className="micro-label">Screens</p>
            <WordCascade id="interface-title" lines={["The platform", "in use."]} delay="1" />
          </div>
          <div className="case-gallery">
            {approvedScreenshots.map((screenshot, index) => (
              <figure className="case-shot" data-featured={index === 0} key={screenshot.src}>
                <a
                  className="case-shot-frame"
                  data-reveal="media"
                  href={screenshot.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${project.title} screenshot ${index + 1} at full size`}
                >
                  <Image
                    src={screenshot.src}
                    width={screenshot.width}
                    height={screenshot.height}
                    sizes={index === 0 ? "100vw" : "(max-width: 680px) 100vw, 50vw"}
                    alt={screenshot.alt}
                  />
                </a>
                <figcaption><span>0{index + 1}</span><p>{screenshot.caption}</p></figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {project.metrics?.length ? (
        <section className="case-results-band section-rule" aria-labelledby="results-title">
          <h2 id="results-title" className="micro-label">Results</h2>
          <dl>
            {project.metrics.map((metric) => (
              <div key={metric.label}>
                <dt>{metric.value}</dt>
                <dd>{metric.label}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section className="case-section section-rule" aria-labelledby="contribution-title">
        <div className="case-section-head">
          <p className="micro-label">{label(0)}</p>
          <WordCascade id="contribution-title" lines={["What I built"]} />
        </div>
        <ul className="contribution-list">
          {project.contributions.map((contribution) => <li key={contribution}>{contribution}</li>)}
        </ul>
      </section>

      <section className="case-section section-rule" aria-labelledby="technology-title">
        <div className="case-section-head">
          <p className="micro-label">{label(1)}</p>
          <WordCascade id="technology-title" lines={["Tech stack"]} />
        </div>
        <ul className="case-tech-list">
          {project.technologies.map((technology) => <li key={technology}>{technology}</li>)}
        </ul>
      </section>

      {project.sections.map((section, index) => (
        <section className="case-section section-rule" key={section.heading}>
          <div className="case-section-head">
            <p className="micro-label">{label(index + 2)}</p>
            <WordCascade lines={[section.heading]} />
          </div>
          <div className="case-section-body">
            {section.body?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.parts?.map((part) => (
              <div className="case-part" key={part.heading}>
                <h3>{part.heading}</h3>
                {part.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            ))}
          </div>
        </section>
      ))}

      {project.sections.length === 0 ? (
        <section className="case-pending section-rule" aria-labelledby="pending-title">
          <div>
            <p className="micro-label">Pending public review</p>
            <WordCascade id="pending-title" lines={["The evidence comes", "before the story."]} delay="1" />
            <p>Problem, users, solution, technical decisions, screenshots, results, and lessons will appear after the project materials are supplied and approved for public display.</p>
          </div>
          <PendingAsset label="Capstone media pending" detail="Approved screenshots will be paired with useful captions and readable full-size views." />
        </section>
      ) : null}

      <section className="inline-cta">
        <p>Want to talk through how it was built?</p>
        <Link className="text-link" href="/contact">Get in <span className="nowrap">touch <ArrowRightIcon /></span></Link>
      </section>
    </article>
  );
}
