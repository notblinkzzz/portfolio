export type Theme = "dark" | "light";

export interface SocialLink {
  label: "GitHub" | "LinkedIn" | "Instagram";
  href: string;
}

export interface SkillGroup {
  label: string;
  items: string[];
}

export interface Education {
  institution: string;
  program: string;
  specialization: string;
  expectedGraduation: string;
}

export interface ImageAsset {
  src: string;
  width: number;
  height: number;
}

export interface Certification {
  id: string;
  title: string;
  issuer: string;
  /** ISO date (YYYY-MM-DD) printed on the certificate. */
  issued: string;
  /** Human-readable date matching the CV, e.g. "Nov 2026". */
  issuedLabel: string;
  issuerLogo: ImageAsset & { alt: string };
  image: ImageAsset & { alt: string };
  verificationCode: string;
  verificationUrl: string;
  href?: string;
}

export interface SiteProfile {
  name: string;
  /** The name used in browser tabs and link previews (user decision, 2026-12-13). */
  displayName: string;
  firstName: string;
  middleName: string;
  lastName: string;
  title: string;
  location: string;
  introduction: string;
  /** First-person hero statement. */
  pitch: string;
  availability: string;
  email?: string;
  /** `cutout`: the same photo with its background removed (same size), used by the Home hero lens. */
  portrait?: { src: string; alt: string; cutout?: string };
  cvHref?: string;
  socialLinks: SocialLink[];
  skills: SkillGroup[];
  education: Education;
  certifications: Certification[];
}

export interface ProjectScreenshot {
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  /** Short label shown on the project-preview carousel. */
  previewLabel: string;
  /** Journey step the case-study gallery groups this screen under (matches the film chapters). */
  step: string;
  /** Shown in the /projects carousel; every approved screen appears in the case-study gallery. */
  carousel?: boolean;
  approvedForPublicDisplay: boolean;
}

/** A presentation poster shown full size in the case study. */
export interface ProjectPoster {
  src: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  caption: string;
}

export interface ProjectFilmChapter {
  label: string;
  /** Start time in seconds. */
  start: number;
}

/** A silent product walkthrough film (audio is stripped at encode time). */
export interface ProjectFilm {
  src: string;
  /** Smaller encode served at 900px and below. */
  srcMobile: string;
  poster: string;
  width: number;
  height: number;
  /** Length in seconds. */
  duration: number;
  /** Accessible name for the film. */
  label: string;
  /** Plain-text walkthrough of what the film shows, read as its description. */
  description: string;
  chapters: ProjectFilmChapter[];
}

export interface ProjectSection {
  heading: string;
  body?: string[];
  /** Optional subsections, each with its own small heading. */
  parts?: { heading: string; body: string[] }[];
}

/** One "What I built" row: a short scannable label and the full sentence. */
export interface ProjectContribution {
  label: string;
  text: string;
}

export interface ProjectMetric {
  value: string;
  label: string;
}

export interface ProjectSystemFact {
  value: string;
  label: string;
  detail: string;
}

export interface Project {
  slug: string;
  title: string;
  client: string;
  eyebrow: string;
  summary: string;
  status: "pending-public-content" | "published";
  featured: boolean;
  role: string;
  period: string;
  team: string;
  statusLabel: string;
  contributions: ProjectContribution[];
  /** Grouped like Home's stack band (rendered by TechStack). */
  technologies: SkillGroup[];
  /** `technologies` without versions, shown in full (wrapping) on the /projects card. */
  stackHighlights: string[];
  sections: ProjectSection[];
  screenshots: ProjectScreenshot[];
  film?: ProjectFilm;
  /** Exhibit posters, shown side by side in the case study. */
  posters?: ProjectPoster[];
  systemFacts: ProjectSystemFact[];
  /** Verified results, worded as on the CV. */
  metrics?: ProjectMetric[];
}
