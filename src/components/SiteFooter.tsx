import { CopyEmailButton } from "@/components/CopyEmailButton";
import { FooterReveal } from "@/components/FooterReveal";
import { ArrowUpIcon } from "@/components/Icon";
import { siteProfile } from "@/content/site";

export function SiteFooter() {
  return (
    // Kept out of the line reveal: as a sticky curtain-reveal footer it sits away from its layout
    // position, which the reveal measures, so its words would stay hidden.
    <footer className="site-footer" data-line-reveal="off">
      <FooterReveal />
      <div className="footer-grid">
        <div className="footer-status">
          <p className="micro-label footer-label">Currently</p>
          <p className="footer-status-line">{siteProfile.availability}</p>
          {siteProfile.email ? (
            <CopyEmailButton email={siteProfile.email} label={siteProfile.email} className="footer-email" icon />
          ) : null}
        </div>
        <div className="footer-links">
          <div>
            <p className="micro-label footer-label">Elsewhere</p>
            {siteProfile.socialLinks.length ? (
              <ul>
                {siteProfile.socialLinks.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} rel="noreferrer" target="_blank">{link.label}</a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-copy">Social links pending.</p>
            )}
          </div>
        </div>
      </div>
      <div className="footer-meta">
        <p>
          <span>© {new Date().getFullYear()} {siteProfile.name}</span>
          <span className="footer-meta-sep" aria-hidden="true"> · </span>
          <span>{siteProfile.location}</span>
        </p>
        <a className="footer-top" href="#" data-line-unit="">
          <span className="footer-top-text">Back to top</span> <ArrowUpIcon />
        </a>
      </div>
    </footer>
  );
}
