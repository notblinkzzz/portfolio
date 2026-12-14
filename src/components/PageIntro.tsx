import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownIcon } from "@/components/Icon";
import { ScrollCue } from "@/components/ScrollCue";

export interface PageIntroFact {
  label: string;
  value: string;
  href?: string;
  /** Marks the link as a file download (shows a download arrow). */
  download?: boolean;
}

interface PageIntroProps {
  title: string;
  /** Lead text; may contain markup (e.g. About's key-phrase underlines). */
  description?: ReactNode;
  /** Short scannable facts shown in the left column. */
  facts?: PageIntroFact[];
  /** Fill the first screen. */
  fill?: boolean;
  /** Show a "Scroll to explore" cue that jumps here (no page uses it at the moment; Home has its own). */
  cueHref?: string;
  /** A decorative layer over the intro (e.g. the Credentials rain). */
  children?: ReactNode;
}

/** Page heading. The page number and name live in the site header, so no in-page label repeats it. */
export function PageIntro({ title, description, facts, fill = false, cueHref, children }: PageIntroProps) {
  return (
    <header className={fill ? "page-intro page-intro--fill" : "page-intro"}>
      <h1>{title}</h1>
      {description ? <p className="page-description">{description}</p> : null}
      {facts?.length ? (
        <dl className="page-intro-facts">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>
                {fact.href ? (
                  fact.download ? (
                    <a href={fact.href} download>
                      {fact.value} <ArrowDownIcon />
                    </a>
                  ) : (
                    <Link href={fact.href}>{fact.value}</Link>
                  )
                ) : (
                  fact.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {cueHref ? <ScrollCue href={cueHref} /> : null}
      {children}
    </header>
  );
}
