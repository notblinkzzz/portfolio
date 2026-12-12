import Link from "next/link";
import { ProjectPreview } from "@/components/ProjectPreview";
import { CopyEmailButton } from "@/components/CopyEmailButton";
import { FlashlightPortrait } from "@/components/FlashlightPortrait";
import { HomeLiquidLens } from "@/components/HomeLiquidLens";
import { ScrollCue } from "@/components/ScrollCue";
import { TechStack } from "@/components/TechStack";
import { WordCascade } from "@/components/WordCascade";
import { featuredProject } from "@/content/projects";
import { siteProfile } from "@/content/site";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/components/Icon";

export default function HomePage() {
  return (
    <>
      <section className="home-hero" aria-labelledby="home-title">
        <div className="hero-kicker">
          <p>{siteProfile.title}</p>
          {/* Phones show one line: "Title · Metro Manila, PH" (separator and short form are hidden on larger screens). */}
          <span className="hero-kicker-sep" aria-hidden="true"> · </span>
          <p>
            <span className="hero-location-full">{siteProfile.location}</span>
            <span className="hero-location-short">Metro Manila, PH</span>
          </p>
        </div>
        <div className="hero-primary">
          <div className="hero-copy">
            <h1 id="home-title" className="hero-name">
              <span>{siteProfile.firstName}</span>
              <span>{siteProfile.middleName}</span>
              <span>{siteProfile.lastName}</span>
            </h1>
            <div className="hero-intro">
              <p>{siteProfile.pitch}</p>
              <div className="button-row">
                <Link className="button button-invert" href={`/projects/${featuredProject.slug}`}>
                  See my work <ArrowUpRightIcon />
                </Link>
                <Link className="text-link" href="/contact">Contact me <ArrowRightIcon /></Link>
              </div>
              <ul className="hero-social" aria-label="Elsewhere">
                {siteProfile.socialLinks.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
                {siteProfile.email ? (
                  <li>
                    <CopyEmailButton email={siteProfile.email} />
                  </li>
                ) : null}
              </ul>
            </div>
            <ScrollCue />
          </div>
          <FlashlightPortrait portrait={siteProfile.portrait} />
        </div>
        <HomeLiquidLens cutoutSrc={siteProfile.portrait?.cutout} />
      </section>

      <section className="stack-band section-rule" aria-labelledby="stack-title">
        <div className="stack-band-rail">
          <p className="micro-label">Stack</p>
          <h2 id="stack-title">What I build with</h2>
        </div>
        <TechStack groups={siteProfile.skills} variant="band" />
      </section>

      <section id="featured-work" className="feature-section" aria-labelledby="featured-title">
        <div className="feature-layout">
          <div className="feature-frame">
            <article className="feature-showcase">
              <div className="feature-copy">
                <p className="micro-label feature-kicker">Featured project</p>
                <p className="feature-client">
                  Capstone project for {featuredProject.client} · {featuredProject.period}
                </p>
                <WordCascade
                  id="featured-title"
                  className="feature-title"
                  lines={["Tourly", "Yours"]}
                  delay="1"
                />
                <p className="feature-summary">
                  {featuredProject.summary}
                </p>
                <div className="feature-role">
                  <p className="micro-label">My role</p>
                  <p>{featuredProject.role}</p>
                </div>
              </div>

              <ProjectPreview project={featuredProject} variant="featured" />
            </article>

            <dl className="feature-system-facts" aria-label="Tourly Yours system facts">
              {featuredProject.systemFacts.map((fact) => (
                <div key={fact.label}>
                  <dt><strong>{fact.value}</strong><span>{fact.label}</span></dt>
                  <dd>{fact.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="home-contact-band">
        <WordCascade
          lines={[
            "Let's build something",
            <>
              {/* A rough marker stroke draws itself under "useful" once its line has revealed (CSS only). */}
              <span className="marker-word">
                useful
                <svg className="marker-stroke" aria-hidden="true" focusable="false" viewBox="0 0 300 20" preserveAspectRatio="none">
                  <path className="marker-pass marker-pass-1" pathLength={1} d="M5 11.3 C 40 7.3, 78 13.3, 118 10 S 196 6.7, 236 10 S 282 11.3, 295 8" />
                  <path className="marker-pass marker-pass-2" pathLength={1} d="M22 15.3 C 70 12, 130 16.7, 182 13.3 S 250 12, 284 14" />
                </svg>
              </span>{" "}
              together.
            </>,
          ]}
          delay="1"
        />
        <Link className="button button-dark" href="/contact">Start a conversation <ArrowUpRightIcon /></Link>
      </section>
    </>
  );
}
