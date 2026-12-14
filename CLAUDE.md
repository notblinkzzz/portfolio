# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**`AGENTS.md` is the binding working agreement. Read it first.** It covers the approved animation scope, accessibility rules, the rule against inventing content, and the handoff checks. Before changing the site, also read `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md` and `docs/MEMORY.md`. `HANDOFF.md` has the latest state and the next step.

This is Johanne "Jamie" Ventura's personal portfolio. It is a static-first Next.js 16 (App Router) + React 19 + strict TypeScript + Tailwind 4 site, deployed on Vercel from `main` (https://jamieventura.vercel.app).

## Commands

```bash
npm run dev          # http://localhost:3000
npm run lint         # ESLint (eslint-config-next)
npm run typecheck    # tsc --noEmit
npm run build        # production build (static pages)
npm run test:e2e     # Playwright, desktop-chromium + mobile-chromium (Pixel 7)
npx playwright test -g "portrait ripple"            # one test by title
npx playwright test --project=desktop-chromium      # one device project
```

- Run lint, typecheck, the Playwright suite and a production build before handing off work.
- Playwright starts `npm run dev` itself and reuses a server that is already running on :3000. Some tests are skipped on purpose for one device project. The portrait-ripple pixel test is known to be occasionally flaky.
- Stop any running `next dev` before `npm run build`. Otherwise Next reports "Another next dev server is already running".
- Next.js 16 differs from older versions. Check `node_modules/next/dist/docs/` before using Next APIs.
- Env vars (see `.env.example`) are public config: `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_FORMSPREE_FORM_ID`. The contact form stays disabled until the form ID is set.

## Architecture

- **Content is data.** Every portfolio fact lives in `src/content/site.ts` (profile, skills, certifications, contact) and `src/content/projects.ts` (Tourly Yours case study). Their types are in `src/types/content.ts`. Server Components import this content directly; there is no CMS, API or database. Optional fields are left out rather than filled with placeholders. `/projects/[slug]` uses `generateStaticParams`.
- **Client islands are narrow.** `"use client"` is used only for a real interaction: theme, header/menu, scroll cue, `FlashlightPortrait` (canvas colour flashlight + ripple), `InteractiveProjectPreview` and `GalleryViewer` (Motion carousels), `BrowserWindow` (the browser-window frame of every image/film viewer but the CV: tabs, window buttons, editable slug address bar with a "can't be reached" page), `CvViewer` (Motion + SVG goo pour), `CaseStory`, `CertificationViewer`, `CopyEmailButton`, `ContactForm` (posts directly to Formspree) and `ScrollRevealController`, `FooterReveal` (turns on the footer curtain reveal when it fits the screen) `ShimmerWall` (Home's closing shimmer wall), `PageTransition` (fade and rising water between pages: React `<ViewTransition>` keyed by pathname, CSS in globals.css; the header is anchored) and `IntroWater` (Home's once-per-visit draining-water intro; an inline script in layout.tsx sets `data-intro` before the first paint, and hero reveals and the portrait's load ripple wait for it through `introState.ts`) and `GravityHold` (About hero's press-and-hold letter burst: the real text hides and letters are drawn on one canvas from a sprite atlas built on press, then made liquid by the `liquid/GooText.ts` WebGL2 pass; DOM untouched, canvases 1×1 between uses) and `ZeroGravity` (Contact heading letters near the cursor float and glide home; same canvas technique, the letter atlas shared through `letterAtlas.ts`) and `PageSweep` (the transition's WebGL water, `liquid/SweepWater.ts`, with a CSS band fallback) and `SmoothScroll` (Lenis wheel smoothing from `lenisScroll.ts`; off under reduced motion, paused while a dialog or the menu is open; jump the window through `scrollWindowInstantly`/`getLenis()` rather than raw `window.scrollTo` so a glide can't overwrite it).
- **The line-by-line reveal is global.** `ScrollRevealController` runs `src/components/lineReveal.ts`. It splits static text in `main` and the footer into `<line-word class="reveal-lw">` elements and measures lines from layout. Reveals replay on every pass and are opacity-only under reduced motion. Text that React renders on the client must be kept out of the split (with `data-line-reveal="off"` or a selector exclusion), or React updates will break.
- **Styling.** Design tokens, layouts, grain/texture filters, reveal states and most component styling are in `src/app/globals.css`. Use its tokens. Strict monochrome, dark-first theme (`data-theme` plus localStorage), Archivo Black for display and Inter for body (via `next/font`).
- **Assets.** Only approved media go in `public/assets/`. Use `next/image` with explicit dimensions.

## Standing user decisions (easy to break)

- Every email reference copies to the clipboard through `CopyEmailButton`. Never add `mailto:` links.
- Motion (`motion/react`, pinned 14.14.0) is allowed only for the /projects preview carousel, the case-study Screens carousel and the CV pour. These three, plus the portrait ripple, play even under reduced motion. Everything else is CSS and respects `prefers-reduced-motion`.
- Never invent or embellish skills, metrics, claims or links. The Tourly Yours source is client-owned and private, and the user did not build its mobile app.
- When an approved decision changes, update the matching `docs/` file. Update `docs/MEMORY.md` only at meaningful checkpoints.
- Commits use conventional-commit prefixes (`feat:`, `fix:`, `docs:`, `chore:`). Claude must never show up as a contributor: commit as the repo owner (`notblinkzzz`, the same identity as the existing history), never as Claude. Add no `Co-Authored-By`, `Claude-Session` or "Generated with Claude Code" lines to commits or PRs. Push to `main` only when asked.
