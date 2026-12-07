import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingAsset } from "@/components/PendingAsset";
import { WordCascade } from "@/components/WordCascade";
import { getProject, projects } from "@/content/projects";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/components/Icon";
import { ImageViewer } from "@/components/ImageViewer";
import { ScrollCue } from "@/components/ScrollCue";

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

  return (
    <article className="case-study">
      <header className="case-hero">
        <h1>{project.title}</h1>
        <p className="case-meta">
          {project.team}<span aria-hidden="true"> · </span>{project.period}<span aria-hidden="true"> · </span>{project.statusLabel}
        </p>
        <div className="case-intro">
          <p className="case-summary">{project.summary}</p>
          <div className="case-role">
            <p className="micro-label">My role</p>
            <p>{project.role}</p>
          </div>
        </div>
        {approvedScreenshots.length ? <ScrollCue href="#screens" /> : null}
      </header>

      {/* The product first: screens come straight after the intro. */}
      {approvedScreenshots.length ? (
        <section id="screens" className="case-media-section section-rule" aria-labelledby="interface-title">
          <div className="case-media-heading case-section-head">
            <p className="micro-label">Screens</p>
            <WordCascade id="interface-title" lines={["The platform in use."]} delay="1" />
          </div>
          <div className="case-gallery">
            {approvedScreenshots.map((screenshot, index) => (
              <figure className="case-shot" data-featured={index === 0} data-reveal="media" key={screenshot.src}>
                {/* Opens the full screenshot in an in-page viewer instead of navigating to the file. */}
                <ImageViewer
                  title={screenshot.caption}
                  image={screenshot}
                  triggerLabel={`View full screenshot: ${screenshot.caption}`}
                  triggerClassName="case-shot-frame"
                  thumbSizes={index === 0 ? "(max-width: 680px) 100vw, 66vw" : "(max-width: 680px) 100vw, 33vw"}
                  chrome
                  wide
                  hint={<span className="case-shot-hint" aria-hidden="true">Expand <ArrowUpRightIcon /></span>}
                />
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
          <WordCascade id="contribution-title" lines={["What I built"]} />
        </div>
        <ul className="contribution-list">
          {project.contributions.map((contribution) => (
            <li key={contribution.label}>
              <span className="contribution-label">{contribution.label}</span>
              <p>{contribution.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="case-section section-rule" aria-labelledby="technology-title">
        <div className="case-section-head">
          <WordCascade id="technology-title" lines={["Tech stack"]} />
        </div>
        <ul className="case-tech-list">
          {project.technologies.map((technology) => <li key={technology}>{technology}</li>)}
        </ul>
      </section>

      {project.sections.map((section) => (
        <section className="case-section section-rule" key={section.heading}>
          <div className="case-section-head">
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
