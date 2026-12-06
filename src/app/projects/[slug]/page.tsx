import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingAsset } from "@/components/PendingAsset";
import { WordCascade } from "@/components/WordCascade";
import { getProject, projects } from "@/content/projects";
import { ArrowUpRightIcon } from "@/components/Icon";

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
  const sectionNumberOffset = project.results?.length ? 4 : 3;

  return (
    <article className="case-study">
      <header className="case-hero">
        <h1>{project.title}</h1>
        <p className="case-summary">{project.summary}</p>
        <div className="case-facts">
          <div><span>Role</span><p>{project.role}</p></div>
          <div><span>Team</span><p>{project.team}</p></div>
          <div><span>Period</span><p>{project.period}</p></div>
          <div><span>Project status</span><p>{project.statusLabel}</p></div>
          <div><span>Access</span><p>{project.sourceNote}</p></div>
        </div>
      </header>

      <section className="case-section section-rule" aria-labelledby="contribution-title">
        <p className="micro-label">01 · Contribution</p>
        <div>
          <WordCascade id="contribution-title" lines={["What I built"]} />
          <ul className="contribution-list">
            {project.contributions.map((contribution) => <li key={contribution}>{contribution}</li>)}
          </ul>
        </div>
      </section>

      <section className="case-section section-rule" aria-labelledby="technology-title">
        <p className="micro-label">02 · Technology</p>
        <div>
          <WordCascade id="technology-title" lines={["Tech stack"]} />
          <ul className="case-tech-list">
            {project.technologies.map((technology) => <li key={technology}>{technology}</li>)}
          </ul>
        </div>
      </section>

      {project.results?.length ? (
        <section className="case-section section-rule" aria-labelledby="results-title">
          <p className="micro-label">03 · Delivered</p>
          <div>
            <WordCascade id="results-title" lines={["What shipped"]} />
            <ul className="case-results">
              {project.results.map((result, index) => (
                <li key={result}><span>0{index + 1}</span>{result}</li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {project.sections.map((section, index) => (
        <section className="case-section section-rule" key={section.heading}>
          <p className="micro-label">{String(index + sectionNumberOffset).padStart(2, "0")}</p>
          <div>
            <WordCascade lines={[section.heading]} />
            {section.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
        </section>
      ))}

      {approvedScreenshots.length ? (
        <section className="case-media-section section-rule" aria-labelledby="interface-title">
          <div className="case-media-heading">
            <p className="micro-label">
              {String(project.sections.length + sectionNumberOffset).padStart(2, "0")} · Screens
            </p>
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

      <footer className="case-footer">
        <p>Want to talk through how it was built?</p>
        <Link className="button button-dark" href="/contact">Get in touch <ArrowUpRightIcon /></Link>
      </footer>
    </article>
  );
}
