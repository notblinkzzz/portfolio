# Architecture

## Stack

Use Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, and custom CSS. Pages are statically rendered from typed local content. Small client islands handle theme, navigation, the scroll cue, the Canvas colour-flashlight portrait, the project-preview carousel, the case-study Screens carousel and its viewer (`GalleryViewer`), the case-study story block (`CaseStory`: which topic is open, the height tween, find-in-page via `hidden="until-found"`, and measuring each heading's last line for its underline), the certificate viewer dialog, reveal observation, Formspree submission, the footer reveal switch (`FooterReveal`), wheel scroll smoothing (`SmoothScroll` with `lenisScroll.ts`, Lenis, approved 2026-12-13: it drives the native window scroll so scroll listeners, sticky and observers are unchanged; touch stays native; it never starts under reduced motion; it pauses while `data-dialog-open` is set or the menu is open; native dialogs, `.menu-overlay` and `[data-lenis-prevent]` scroll natively; code that jumps the window uses `scrollWindowInstantly` or `getLenis()`), and Home's closing shimmer wall (`ShimmerWall`: an IntersectionObserver runs its transform-only sweep only while on screen and shifts each row so one word lands on its step, so the lit words read the sentence (again on resize and once fonts load), and times each to light as the sweep passes; it is kept out of the line reveal). `ScrollRevealController` also runs `lineReveal.ts`, which splits static text in `main` and the footer into `<line-word class="reveal-lw">` elements (a custom tag, so no existing `span` selector can style them). Real spaces stay as text, so copied text and the accessibility tree are unchanged. Lines are measured from layout (`offsetTop`), so entrance transforms never skew them. They are re-measured on resize, content shifts and font load, and each line's state is updated from cached positions on scroll. Client-rendered text must stay out of the split (it is excluded by selector or `data-line-reveal="off"`), because React updates those text nodes. Motion (`motion` 14.14.0, imported from `motion/react`) is approved for the project-preview carousel and the About CV viewer pour (2026-12-06) and the case-study Screens carousel (2026-12-10); every other animation stays in CSS. Liquid effects draw on the GPU through `src/components/liquid/LiquidCanvas.ts` (2026-12-13, no dependency): one WebGL2 fragment shader sums a bounded metaball kernel over up to 64 circles plus an optional box filled to a sloshing level, anti-aliases the edge from the field slope and can show a texture inside. Per frame only uniforms change; it scissors to the area the liquid covers, caps the pixel ratio (2, or 1.5 on 4-core devices), steps the resolution down after a run of long frames, and reports context loss so callers fall back. The Home portrait's ripple is drawn by a sibling WebGL2 shader, `src/components/liquid/WaterRipple.ts` (refraction of the painted photo plus the flashlight and the colour-band mask uploaded per frame at quarter resolution), with the CSS rings as fallback. The blob physics (spring lead, trailing drops, wobble, pointer/tap/drift, sleep when hidden) live in `src/components/liquid/liquidBlob.ts`, shared by `LiquidTitle` and `HomeLiquidLens`. `themeNegative.ts` repaints a DOM subtree into a canvas once (glyphs placed from layout, minus any reveal offset; backgrounds, borders and text colour-mapped to the opposite theme), and `portraitMatte.ts` finds the portrait's studio wall by flood fill so the lens can cut the person out. The Credentials hero's rain is a separate small shader, `src/components/liquid/RainCanvas.ts` (procedural streaks in hashed lanes, no per-drop data, plus the water below a surface passed as 96 heights), driven by `HeroRain` (a spring-column wave simulation on the CPU, rendered only while the hero is on screen and the tab visible; after the rain only the water's strip is redrawn, by scissor, at 30 fps). `PageIntro` takes `children` for such a layer. The footer's curtain reveal is CSS (`main` above a sticky `.site-footer`); `FooterReveal`, a tiny island in `SiteFooter`, turns it on only while the footer fits the screen (ResizeObserver, nothing per frame), and the footer is out of the line reveal (`data-line-reveal="off"`). Users of LiquidCanvas: `HomeLiquidLens` (the Home hero's opposite-theme lens), `LiquidTitle` (the /projects hero blob, its own rAF loop that runs only while the hero is on screen and the tab is visible) and `CvViewer` (the pour, still timed by Motion tweens; the SVG goo filter is its fallback).

Node.js 26 LTS is the deployment target; Node 22.14+ can run the project locally. npm owns the lockfile. Versions were checked on 2026-12-06 and are pinned in `package.json`.

## Routes and source layout

- `/`, `/about`, `/projects`, `/projects/[slug]`, `/credentials`, `/contact`
- `src/app`: route composition, metadata, sitemap, robots, and global styles
- `src/components`: shared server components and narrowly scoped client interactions
- `src/content` and `src/types`: authoritative portfolio facts and schemas
- `public`: approved media only

`generateStaticParams` builds project routes. Server Components read content directly; no runtime content API exists.

## Content model

`SiteProfile` contains confirmed identity, background, education, skills, optional contact/social/CV/portrait data, and availability. `Project` contains a slug, client, public status, summary, confidentiality note, role, period, team context, completion label, structured system facts, contributions, technologies, stack highlights (version-free tags for the /projects card), editorial sections, screenshots with intrinsic dimensions plus alt/caption/approval, and optional results. Optional fields are omitted rather than fabricated.

## Interaction and data flow

```mermaid
flowchart LR
  C[Typed repository content] --> S[Static Server Components]
  S --> V[Pre-rendered portfolio routes]
  V --> I[Small browser interaction islands]
  I --> F[Formspree contact endpoint]
  V --> A[Optimized approved assets]
```

The theme uses `data-theme` and localStorage after explicit choice. The flashlight portrait draws the approved image to greyscale and colour canvases and reveals colour through a CSS radial-gradient mask driven by registered custom properties.

## Contact and configuration

The browser posts name, email, and message directly to `https://formspree.io/f/{publicFormId}`. `NEXT_PUBLIC_FORMSPREE_FORM_ID` is public configuration, not a secret. Formspree account API keys must never reach the browser. Formshield, honeypot, and production-domain restriction provide basic spam controls. Submissions are processed and retained by Formspree under its policies.

## Assets, SEO, and deployment

Helvetica Neue is excluded until a web license is verified. Archivo Black and Inter are self-hosted at build time through `next/font`. Images use `next/image`, explicit dimensions, descriptive alt text, and priority only when above the fold.

Each route owns title and description metadata. The project route generates project metadata. The app provides an Open Graph image, canonical base from `NEXT_PUBLIC_SITE_URL`, `sitemap.ts`, `robots.ts`, and structured identity/project data once all referenced facts are confirmed.

Vercel builds from GitHub using Node 26 LTS. Preview deployments are review environments; production is https://jamieventura.vercel.app (deployed 2026-12-07 from `main` of `notblinkzzz/portfolio`) with `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_FORMSPREE_FORM_ID` set. `@vercel/speed-insights` and `@vercel/analytics` render in the root layout and only collect on Vercel deployments.
