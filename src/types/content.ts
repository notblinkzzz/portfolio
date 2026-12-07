export type Theme = "dark" | "light";

export interface SocialLink {
  label: "GitHub" | "LinkedIn" | "Instagram";
  href: string;
  iconSrc: string;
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
  portrait?: { src: string; alt: string };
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
  approvedForPublicDisplay: boolean;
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
  technologies: string[];
  /** `technologies` without versions, shown as a sideways-scrolling row on the /projects card. */
  stackHighlights: string[];
  sections: ProjectSection[];
  screenshots: ProjectScreenshot[];
  systemFacts: ProjectSystemFact[];
  /** Verified results, worded as on the CV. */
  metrics?: ProjectMetric[];
}
