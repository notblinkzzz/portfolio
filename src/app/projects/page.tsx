import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/Icon";
import { ProjectPreview } from "@/components/ProjectPreview";
import { ProjectsHero } from "@/components/ProjectsHero";
import { WordCascade } from "@/components/WordCascade";
import { projects } from "@/content/projects";

export const metadata: Metadata = {
  title: "Projects",
  description: "Tourly Yours, the capstone where Johanne Ventura built the React web app and Laravel API.",
};

export default function ProjectsPage() {
  const project = projects[0];

  return (
    <>
      <ProjectsHero
        title="What I've built."
        description="The projects I've built, the decisions behind them, and how the pieces fit together."
        textureSrc="/assets/images/background-project.jpg"
      />
      <article id="capstone" className="project-card section-rule" aria-labelledby="project-card-title">
        <div className="project-card-copy">
          <p className="micro-label">Capstone project</p>
          <WordCascade id="project-card-title" className="project-card-title" lines={[project.title]} />
          <p className="project-lede">{project.summary}</p>
          <dl className="project-card-facts">
            <div><dt>Role</dt><dd>Full-stack developer · web app and backend</dd></div>
            <div><dt>Period</dt><dd>{project.period}</dd></div>
            <div><dt>Team</dt><dd>{project.team}</dd></div>
            <div><dt>Status</dt><dd>{project.statusLabel}</dd></div>
            <div>
              <dt>Stack</dt>
              <dd>
                {/* The whole stack wraps onto as many lines as it needs: nothing hidden, no sideways scroll. */}
                <ul className="project-card-stack">
                  {project.stackHighlights.map((item, index) => (
                    <li key={item}>
                      {item}
                      {index < project.stackHighlights.length - 1 ? (
                        <span className="project-card-stack-sep" aria-hidden="true">·</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
          <Link className="text-link project-card-cta" href={`/projects/${project.slug}`}>Read the case study <ArrowRightIcon /></Link>
        </div>
        <ProjectPreview project={project} />
        {/* Stacked layouts: facts, then the screenshot, then the action (user decision, 2026-12-12). */}
        <Link className="text-link project-card-cta project-card-cta--below" href={`/projects/${project.slug}`}>Read the case study <ArrowRightIcon /></Link>
      </article>
    </>
  );
}
