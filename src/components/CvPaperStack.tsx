import { CvViewer } from "@/components/CvViewer";
import { ArrowDownIcon } from "@/components/Icon";

interface CvPaperStackProps {
  cvHref?: string;
}

/** Compact CV strip: a small paper thumbnail, a one-line summary, and the download actions. */
export function CvPaperStack({ cvHref }: CvPaperStackProps) {
  return (
    <div className="cv-strip" data-reveal="paper-stack">
      <div className="cv-thumb" aria-hidden="true">
        <span className="cv-sheet cv-sheet-left" />
        <span className="cv-sheet cv-sheet-right" />
        <span className="cv-card">
          <span className="cv-card-topline">
            <span>Curriculum Vitae</span>
            <span>JV</span>
          </span>
          <span className="cv-name">Johanne<br />Ventura</span>
          <span className="cv-card-lines" />
        </span>
      </div>
      <div className="cv-strip-copy">
        <h2 id="cv-title">One-page CV</h2>
        <p>Education, skills, capstone project, certifications, and leadership on one page.</p>
      </div>
      {cvHref ? (
        <div className="cv-actions">
          <a className="button button-dark" href={cvHref} download>
            Download PDF <ArrowDownIcon />
          </a>
          <CvViewer cvHref={cvHref} />
        </div>
      ) : (
        <div className="cv-pending" role="note">CV download pending approved file.</div>
      )}
    </div>
  );
}
