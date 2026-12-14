# Johanne Jamieson Ventura — Portfolio <img align="right" src="https://visit-counter.vercel.app/counter.png?page=notblinkzzz/portfolio" alt="Repository views" height="40">

**Live site: [jamieventura.vercel.app](https://jamieventura.vercel.app/)**

My personal portfolio: a full-stack developer based in Metro Manila, Philippines, looking for an internship. It introduces who I am, walks through my capstone project, **Tourly Yours**, as a full case study, and lists my education and certifications.

Built with **Next.js 16**, **React 19** and **strict TypeScript**, rendered statically from typed content in the repository.

## Pages

| Route | What's there |
| --- | --- |
| `/` | Introduction, an interactive colour-flashlight portrait, and a featured film of Tourly Yours |
| `/about` | Background, grouped skills, and the CV (view in the browser or download) |
| `/projects` | Selected work, with a swipeable screen preview of Tourly Yours |
| `/projects/tourly-yours` | The case study: results, product screens, exhibit posters, the project story, and the tech stack |
| `/credentials` | Education and industry certifications, each viewable in place |
| `/contact` | Email (copies to the clipboard), social links, and a contact form |

## Highlights

- **Static first.** Every page is pre-rendered from typed content in `src/content`; there's no CMS, database or runtime content API.
- **Small client islands.** Client Components exist only where there's a real interaction: the theme switch, menu, portrait, carousels, image viewers, the case-study story block and the contact form.
- **Accessible by default.** Semantic HTML, keyboard support with visible focus rings (shown for keyboard use, not for clicks or taps), and `prefers-reduced-motion` respected throughout.
- **Responsive.** Layouts are checked from 320px phones up to wide desktops, with phone-specific patterns such as a compact accordion for the case-study story.
- **Dark first.** Dark mode on the first visit, with a remembered light/dark choice.
- **CSS-first motion.** Line-by-line text reveals and hand-drawn underlines are plain CSS; [Motion](https://motion.dev) is used only for the two screen carousels and the CV viewer.

## Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS 4 and custom CSS with shared design tokens
- **Motion:** Motion 14 (`motion/react`), limited to the carousels and the CV viewer
- **Contact form:** Formspree
- **Testing:** Playwright end-to-end tests on desktop and mobile Chromium
- **Quality:** ESLint (`eslint-config-next`), `tsc --noEmit`
- **Hosting:** Vercel, with Speed Insights and Web Analytics

## Getting started

Requires Node.js 22.14 or newer (Node 26 LTS recommended) and npm.

```bash
npm install
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

### Environment variables

Both values are public configuration, not secrets.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | The site's canonical URL, used for metadata, the sitemap and social previews |
| `NEXT_PUBLIC_FORMSPREE_FORM_ID` | The public Formspree form ID. The form stays disabled until it's set. Never put a Formspree account API key here. |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm run test:e2e` | Run the Playwright tests (first run: `npx playwright install chromium`) |

Lint, type checking, the browser tests and a production build all pass before every change is committed.

## Project structure

```text
src/
  app/          Routes, metadata, sitemap, robots and global styles
  components/   Shared Server Components and small client interactions
  content/      The portfolio's facts: profile, credentials and projects
  lib/          Small helpers (site URL)
  types/        Content schemas
public/         Approved images, posters, film and CV
tests/          Playwright end-to-end tests
docs/           Product, architecture and design decisions
```

The design and architecture decisions behind the site are recorded in [`docs/`](docs), starting with [`docs/DESIGN.md`](docs/DESIGN.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## About the content

- **Tourly Yours** was a four-person capstone project built for Jazgot Tour Services in 2025–2026. This repository holds the portfolio's case study, screenshots and film.
- Everything described on the site, from project claims and metrics to skills and certifications, is real and verified. Nothing is placeholder or invented.

## License

© Johanne Jamieson Ventura. The code is shared for reference. My personal content (text, portrait, CV, certificates, and the Tourly Yours screenshots, posters and film) isn't licensed for reuse.
