import { CvViewer } from "@/components/CvViewer";
import { ArrowDownIcon } from "@/components/Icon";

interface CvStripProps {
  cvHref?: string;
}

/** Type-led CV row: the heading (which opens the CV viewer) on the left; summary and Download PDF on the right, bottom-aligned. */
export function CvStrip({ cvHref }: CvStripProps) {
  return (
    <div className="cv-strip">
      <div className="cv-strip-head">
        <h2 id="cv-title">One-page CV</h2>
        {/* The heading itself opens the CV: View CV is stretched over it, arrow at its end. */}
        {cvHref ? <CvViewer cvHref={cvHref} variant="heading" /> : null}
      </div>
      <div className="cv-strip-body">
        <p className="cv-strip-summary">Education, skills, capstone project, certifications, and leadership on one page.</p>
        {cvHref ? (
          <div className="cv-actions">
            <a className="text-link" href={cvHref} download>
              Download PDF <ArrowDownIcon />
            </a>
          </div>
        ) : (
          <div className="cv-pending" role="note">CV download pending approved file.</div>
        )}
      </div>
    </div>
  );
}
