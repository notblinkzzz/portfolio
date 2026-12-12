import { LiquidTitle } from "@/components/LiquidTitle";
import { ScrollCue } from "@/components/ScrollCue";

interface ProjectsHeroProps {
  title: string;
  description: string;
  /** Approved image shown inside the liquid blob, with the heading and description redrawn over it. */
  textureSrc: string;
  cueHref: string;
}

/**
 * The Projects page's first screen: the same full-screen intro as About and Credentials, with a liquid
 * blob over the heading (LiquidTitle). The heading stays real text and reveals like every other one.
 */
export function ProjectsHero({ title, description, textureSrc, cueHref }: ProjectsHeroProps) {
  return (
    <header className="page-intro page-intro--fill projects-hero">
      <h1>{title}</h1>
      <p className="page-description" data-liquid-text>{description}</p>
      <LiquidTitle textureSrc={textureSrc} />
      <ScrollCue href={cueHref} />
    </header>
  );
}
