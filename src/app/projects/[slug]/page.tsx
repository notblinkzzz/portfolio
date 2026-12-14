import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingAsset } from "@/components/PendingAsset";
import { WordCascade } from "@/components/WordCascade";
import { getProject, projects } from "@/content/projects";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/components/Icon";
import { ImageViewer } from "@/components/ImageViewer";
import { GalleryViewer } from "@/components/GalleryViewer";
import { CaseStory } from "@/components/CaseStory";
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
      </header>

      {/* The product first: screens come straight after the intro, with the exhibit posters underneath. */}
      {approvedScreenshots.length || project.posters?.length ? (
        <section id="screens" className="case-media-section section-rule" aria-labelledby="interface-title">
          <div className="case-media-heading case-section-head">
            <p className="micro-label">Screens</p>
            <WordCascade id="interface-title" lines={["A look inside."]} delay="1" />
          </div>
          {approvedScreenshots.length ? (
            <GalleryViewer
              shots={approvedScreenshots.map(({ src, width, height, alt, caption, step, previewLabel }) => ({
                src,
                width,
                height,
                alt,
                caption,
                step,
                label: previewLabel,
              }))}
            />
          ) : null}
          {project.posters?.length ? (
            // A smaller row under the carousel, part of the same section (user decision, 2026-12-10).
            <section className="case-exhibit" aria-labelledby="exhibit-title">
              <h3 id="exhibit-title" className="micro-label case-exhibit-label">From the exhibit</h3>
              <div className="case-poster-grid">
                {project.posters.map((poster) => (
                  <figure className="case-poster-figure" data-reveal="media" key={poster.src}>
                    <ImageViewer
                      title={poster.title}
                      image={poster}
                      triggerLabel={`View full poster: ${poster.title}`}
                      address={poster.caption}
                      triggerClassName="case-poster-frame"
                      thumbSizes="(max-width: 680px) 44vw, 240px"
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

      <section className="case-section case-section--compact section-rule" aria-labelledby="contribution-title">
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

      <section className="case-section case-section--compact section-rule" aria-labelledby="technology-title">
        <div className="case-section-head">
          <WordCascade id="technology-title" lines={["Tech stack"]} />
        </div>
        <TechStack groups={project.technologies} variant="band" />
      </section>

      {/* The story topics share one block: headings on the left, the open topic on the right. */}
      {project.sections.length ? <CaseStory sections={project.sections} /> : null}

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

      {/* The one closing strip kept (user decision 2026-12-14): it follows the full build story, where a
          reader is most likely to want to talk. About and Credentials end at the footer. */}
      <section className="inline-cta inline-cta--beside">
        <p>Want to talk through how it was built?</p>
        <Link className="text-link" href="/contact">Get in <span className="nowrap">touch <ArrowRightIcon /></span></Link>
      </section>
    </article>
  );
}
