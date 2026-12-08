import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingAsset } from "@/components/PendingAsset";
import { WordCascade } from "@/components/WordCascade";
import { getProject, projects } from "@/content/projects";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/components/Icon";
import { ImageViewer } from "@/components/ImageViewer";
import { ScrollCue } from "@/components/ScrollCue";
import { GalleryViewer } from "@/components/GalleryViewer";
import { ProjectFilm } from "@/components/ProjectFilm";
import { TechStack } from "@/components/TechStack";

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
      {/* Split hero: the text on the left, the product film and its chapters on the right. */}
      <header className="case-hero" data-film={project.film ? "true" : undefined}>
        <h1>{project.title}</h1>
        <p className="case-meta">
          {project.team}<span aria-hidden="true"> · </span>{project.period}<span aria-hidden="true"> · </span>{project.statusLabel}
        </p>
        {project.film ? <ProjectFilm film={project.film} variant="hero" /> : null}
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
            <WordCascade id="interface-title" lines={["A look inside."]} delay="1" />
          </div>
          <GalleryViewer
            shots={approvedScreenshots.map(({ src, width, height, alt, caption, step }) => ({ src, width, height, alt, caption, step }))}
          />
        </section>
      ) : null}

      {project.posters?.length ? (
        <section className="case-section case-poster section-rule" aria-labelledby="poster-title">
          <div className="case-section-head">
            <WordCascade id="poster-title" lines={[project.posters.length > 1 ? "Exhibit posters" : "Exhibit poster"]} />
          </div>
          <div className="case-poster-grid">
            {project.posters.map((poster) => (
              <figure className="case-poster-figure" data-reveal="media" key={poster.src}>
                <ImageViewer
                  title={poster.title}
                  image={poster}
                  triggerLabel={`View full poster: ${poster.title}`}
                  triggerClassName="case-poster-frame"
                  thumbSizes="(max-width: 680px) 90vw, 420px"
                  hint={<span className="case-shot-hint" aria-hidden="true">Expand <ArrowUpRightIcon /></span>}
                />
                <figcaption>
                  <strong>{poster.title}</strong>
                  <span>{poster.caption}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {project.metrics?.length ? (
        <section className="case-results-band section-rule" aria-labelledby="results-title">
          {/* Same heading column as the other case-study sections, so "Results" reads at section size. */}
          <div className="case-section-head">
            <WordCascade id="results-title" lines={["Results"]} />
          </div>
          <div className="case-results-body">
            <dl>
              {project.metrics.map((metric) => (
                <div key={metric.label}>
                  <dt>{metric.value}</dt>
                  <dd>{metric.label}</dd>
                </div>
              ))}
            </dl>
          </div>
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
        <TechStack groups={project.technologies} variant="band" />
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
