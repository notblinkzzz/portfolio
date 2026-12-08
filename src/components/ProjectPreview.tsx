import { InteractiveProjectPreview, type PreviewSlide } from "@/components/InteractiveProjectPreview";
import { ProjectFilm } from "@/components/ProjectFilm";
import type { Project } from "@/types/content";

interface ProjectPreviewProps {
  project: Project;
  variant?: "featured" | "index";
}

export function ProjectPreview({ project, variant = "index" }: ProjectPreviewProps) {
  const href = `/projects/${project.slug}`;
  const linkLabel = `View the full ${project.title} capstone project`;

  // Home plays the product film; /projects keeps the screenshot carousel (user decision, 2026-12-09).
  if (variant === "featured" && project.film) {
    return <ProjectFilm film={project.film} variant="preview" href={href} linkLabel={linkLabel} />;
  }

  const slides: PreviewSlide[] = project.screenshots
    .filter((screenshot) => screenshot.approvedForPublicDisplay && screenshot.carousel)
    .map(({ src, width, height, alt, previewLabel }) => ({ src, width, height, alt, label: previewLabel }));

  return (
    <InteractiveProjectPreview
      href={href}
      variant={variant}
      slides={slides}
      sizes={variant === "featured" ? "(max-width: 900px) 100vw, 62vw" : "(max-width: 900px) 100vw, 66vw"}
      ariaLabel={linkLabel}
    />
  );
}
