# Product Requirements Document

## Product and audience

Johanne Jamieson Ventura's portfolio supports internship applications, future employment, and professional visibility. Primary visitors are recruiters, hiring managers, technical reviewers, collaborators, and professional contacts.

The core journey is: understand Johanne's identity quickly, inspect the capstone project, verify background and contribution, then contact Johanne or download the CV. A secondary journey moves directly from About or Credentials to contact.

## Confirmed requirements

- Routes: Home, About, Projects, one capstone-project detail page, Credentials, and Contact.
- Dark-first black-and-white presentation with an explicit remembered theme choice.
- Responsive editorial layouts for mobile, tablet, laptop, and wide screens.
- One real academic project only: Tourly Yours, a 2026 four-person capstone developed during 2025–2026 for capstone client Jazgot Tour Services. Source remains private because it is client-owned.
- Repository-maintained content; no CMS, database, authentication, admin panel, or blog.
- Two restrained tactile interactions—the colour-flashlight portrait with its water-droplet ripple (replaced the scratch-away portrait on 2026-12-06) and the View CV liquid pour—plus the project preview carousel and product film.
- Visible email (copy to clipboard, never `mailto:`) and verified social links; the contact form sends through Formspree (live and verified 2026-12-07) and stays disabled whenever no form ID is configured.
- WCAG 2.2 AA-oriented semantics, contrast, keyboard support, focus visibility, and reduced motion.

## Page and content needs

- **Home:** three-line name, Full Stack Developer title, verified introduction, guided portrait interaction, a single-viewport editorial Tourly Yours feature, project and contact actions. Availability remains available elsewhere in the site rather than repeating in the hero.
- **About:** background, confirmed skills, a type-led CV row, and direct CV download/browser viewing.
- **Projects:** selected work presented through product thinking, architecture, engineering decisions, and detailed case-study evidence, with room for future entries without redesign.
- **Capstone project:** overview, problem, users, solution, role, contributions, technologies, features, flows, approved architecture, decisions, challenges, screenshots, verified results, and lessons.
- **Credentials:** education and supplied certifications.
- **Contact:** email, name/email/message form, service status, social links, and email fallback.

## Acceptance criteria

- Every route renders from 320px through wide desktop without horizontal overflow.
- Identity, title, location, availability, primary project, CV path, and contact path are understandable without relying on animation.
- All controls are keyboard operable with visible focus; reduced-motion removes decorative movement.
- The first visit is dark; an explicit theme choice survives reload.
- The contact form reports success only after provider acceptance and exposes a usable recovery path on failure.
- No unpublished client information, fake work, empty project cards, invented metrics, or broken links appear.
- Lint, strict type checking, focused browser tests, and production build pass before release.

## Exclusions

Blog, CMS, database, authentication, admin tools, project filtering, audio, custom cursor, scroll hijacking, 3D scenes, and public capstone source code are excluded.

Approved since, so no longer excluded: the short once-per-visit water intro on Home, and small WebGL2 effects (2026-12-13; see [Design](./DESIGN.md)).

## Missing materials and decisions

Supplied and integrated: professional portrait, public CV PDF, email, LinkedIn/GitHub/Instagram profiles, the approved Tourly Yours narrative, ten approved interface screenshots (landing, sign in, three questionnaire steps, dashboard, two AI-itinerary setup steps, two generated-itinerary views; 2026-12-09), the project and research exhibit posters (published as supplied, including team and adviser names, by user decision 2026-12-09), a 25-second Tourly Yours walkthrough film (2026-12-09; shown silent with its audio stripped, so the audio exclusion stands), and eight certifications with certificate images and issuer logos. Formspree is configured and verified (2026-12-07). Pending: additional visual references and any license proving Helvetica Neue web-embedding rights. Until supplied, the UI keeps explicit editorial pending states and omits unavailable actions.
