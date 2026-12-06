import { InteractiveProjectPreview, type PreviewSlide } from "@/components/InteractiveProjectPreview";
import type { Project } from "@/types/content";

interface ProjectPreviewProps {
  project: Project;
  variant?: "featured" | "index";
}

export function ProjectPreview({ project, variant = "index" }: ProjectPreviewProps) {
  const slides: PreviewSlide[] = project.screenshots
    .filter((screenshot) => screenshot.approvedForPublicDisplay)
    .map(({ src, width, height, alt, previewLabel }) => ({ src, width, height, alt, label: previewLabel }));

  return (
    <InteractiveProjectPreview
      href={`/projects/${project.slug}`}
      variant={variant}
      slides={slides}
      sizes={variant === "featured" ? "(max-width: 900px) 100vw, 62vw" : "(max-width: 900px) 100vw, 66vw"}
      ariaLabel={`View the full ${project.title} capstone project`}
    />
  );
}
