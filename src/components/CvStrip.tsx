import { CvViewer } from "@/components/CvViewer";
import { ArrowDownIcon } from "@/components/Icon";

interface CvStripProps {
  cvHref?: string;
}

/** Type-led CV row: display heading on the left; summary and actions on the right, bottom-aligned. */
export function CvStrip({ cvHref }: CvStripProps) {
  return (
    <div className="cv-strip">
      <h2 id="cv-title">One-page CV</h2>
      <div className="cv-strip-body">
        <p className="cv-strip-summary">Education, skills, capstone project, certifications, and leadership on one page.</p>
        {cvHref ? (
          <div className="cv-actions">
            <a className="text-link" href={cvHref} download>
              Download PDF <ArrowDownIcon />
            </a>
            {/* The pour starts from this button's arrow, measured at click time. */}
            <CvViewer cvHref={cvHref} />
          </div>
        ) : (
          <div className="cv-pending" role="note">CV download pending approved file.</div>
        )}
      </div>
    </div>
  );
}
