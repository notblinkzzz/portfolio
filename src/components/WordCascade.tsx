import { Fragment } from "react";

interface WordCascadeProps {
  as?: "h1" | "h2" | "p";
  lines: string[];
  id?: string;
  className?: string;
  /** Kept for existing call sites; line reveals are timed by scroll position instead. */
  delay?: "1" | "2" | "3";
}

/**
 * Display headline whose authored lines break where written. Like all other text, it
 * reveals one visual line at a time as each line is reached (see lineReveal.ts).
 */
export function WordCascade({ as: Tag = "h2", lines, id, className }: WordCascadeProps) {
  return (
    <Tag id={id} className={className}>
      {lines.map((line, index) => (
        <Fragment key={`${line}-${index}`}>
          <span className="reveal-line">{line}</span>
          {/* Real spaces keep copied text and screen-reader output readable. */}
          {index < lines.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}
