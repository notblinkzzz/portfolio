# Portfolio Handoff

Last updated: 2026-12-23  
Workspace: `C:\VSCODE\Porfolio`

Before changing the site, read `AGENTS.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, and `docs/MEMORY.md`. Also inspect the current files instead of relying only on this summary.

## Goal

Build a polished, responsive portfolio for Johanne Jamieson Ventura that supports internship applications, employment opportunities, and professional visibility. The site should let recruiters and technical reviewers quickly understand Johanne's identity, inspect the Tourly Yours capstone, verify Johanne's contribution and background, download the CV, and make contact.

The visual direction is a dark-first, full-bleed editorial portfolio inspired by the supplied Propagande references without copying their identity. It uses oversized typography, controlled grain, restrained interactions, semantic HTML, keyboard access, and reduced-motion support.

## Current state

**Live and deployed.** https://jamieventura.vercel.app, built from `main` of https://github.com/notblinkzzz/portfolio (Vercel redeploys on every push). `git log` has the latest commit. Bullets below are a dated log: where a later bullet or the "Latest changes" section contradicts an earlier one, the later one wins, and `docs/DESIGN.md` is the authoritative description of the current UI.

### Speed pass (2026-12-23)

- Request: make the site faster and smoother without changing any animation. The rules this left behind are in "Performance rules" in `docs/ARCHITECTURE.md`; read them before touching the portrait, reveals, film or shaders.
- **Portrait:** Home downloaded the 4000×6000 original (1.4 MB) and drew it, undecoded, on the main thread up to four times. It now uses `johanne-ventura-portrait-1920.webp` through `next/image` (63K on a phone), decoded first and painted once per size. The lens cut-out is a 27K outline-only copy instead of an optimized 8.8 MB PNG. The originals are still in `public/assets/images/`, unused by the site.
- **Ripple:** the colour bands are worked out in arithmetic instead of drawn as canvas gradients and read back every frame (`addBand`; on average 0.4 of 255 levels from the old result). The colour still ends 3.85s after a click.
- **Reveals:** `lineReveal.ts` and `ScrollRevealController` measure first, then write, and skip writes that change nothing.
- **Film chapter bars:** WAAPI animations synced to the video's events; the per-frame `--progress` loop is gone.
- **Also:** shared shader setup (`liquid/program.ts`), the blob's rest box measured four times a second, /projects neighbour screens preloaded 0.6s after the card arrives, optimized images cached for 31 days.
- Tried and dropped: preloading the film poster (no gain). Left alone: the CV pour, and the per-word reveal's restyling while scrolling, which is the approved look itself.
- **Bug caught on the way:** a responsive `<img>` reports a natural size scaled to its layout, so drawing from it cropped the portrait wrongly. New test: "portrait: the web-sized photo is drawn whole, with the person centred".
- Clean-up: unused issuer-logo data removed (logos were dropped 2026-12-12; the files are still in `certifications/logos/`), ESLint ignores `.claude/`, outdated docs and the header comment corrected.

### Menu after scrolling (fix, 2026-12-13)

- Bug (also live on Vercel): scrolling down a page and opening the menu hid the header. The menu locked scrolling with `overflow: hidden` on `<body>`, and Lenis's stopped state puts `overflow: clip` on `<html>`. Once `<html>` has its own overflow, `<body>`'s no longer locks the window: the body becomes its own scroll box and the sticky header sticks to its top, off screen. `SiteHeader` now locks on `<html>` instead. Test: "opening the menu after scrolling keeps the header on screen".

### Media viewers as browser windows (2026-12-14)

- New `src/components/BrowserWindow.tsx` frames `GalleryViewer`, `ImageViewer` (posters, certificates) and `ProjectFilm`'s dialog as a browser window: tabs (screens / chapters), minimize (shrinks into the opener via WAAPI, then closes), maximize/restore (`data-maximized` on the dialog, FLIP animation), back/forward/reload, a slug address bar that is an editable input (Enter on a different address shows the "This site can't be reached" page; Reload restores the image via `onRefresh`), and a loading line. Phones get a bottom phone-browser bar (CSS only). Gallery tabs use each screen's `previewLabel`. Tests use the raised tab's aria-label ("Screen 3 of 10: Travel style") instead of the removed "03 / 10" title. See DESIGN.md.

### Contact hero: zero-gravity letters (2026-12-14)

- Added `src/components/ZeroGravity.tsx` (inside `.contact-hero` on `/contact`) and the "Contact hero zero-gravity letters" CSS in `globals.css`.
- The letter measuring and atlas code moved from `GravityHold.tsx` into `src/components/letterAtlas.ts` (`measureLetters`, `BaseLetter`, easing helpers); GravityHold behaves exactly as before.
- Physics: letters within R (1.6× the heading font size) of the pointer pick up its velocity (capped), scaled by (1 − d/R)², plus a slow spin; zero-g drag keeps 55% of speed per second; a resting mouse lifts them (made stronger at Jamie's request the same day: push 4.2, lift 130px/s², letter speed cap 950px/s, faster tumble). After 1s untouched a letter glides home over about 2500ms as a critically damped spring solved exactly per frame (x = home + (A + Bt)e^(-wt), w = 6.6/2.5s), starting from its own velocity and spin so nothing stops suddenly (Jamie disliked the eased version's halt; 900ms, then 1600ms, then 2.5s at Jamie's request); it counts as home within 0.25px and nearly still. Letters bounce softly inside the hero.
- The layer reports `data-floating` (letters away from home; a radius ring was tried and removed at Jamie's request); the hero gets `data-zero-g` while the canvas stands in for the heading.
- Tests: "Contact hero: letters near the cursor float…" (desktop) and "Contact hero: a sideways finger drag floats the letters…" (mobile, CDP touch events; also checks reduced motion).

### About hero: gravity hold (2026-12-14)

- Follow (later the same day): while charging, the centre eases toward the held pointer (`1 - e^(-7dt)` per frame, clamped 16px inside the hero). Orbit angles stay measured from the press point; each letter adds `(centre - press) * p` as it joins the ring, so letters still at home stay put. A non-passive `touchmove` on the hero prevents scrolling only while charging. Test: "About hero: the held black hole follows the cursor…" (canvas ink centroid before and after a drag).
- Fix: the `.gravity-layer` (and `.zero-g-layer`) carry `data-line-reveal="off"`; the line reveal had split the tooltip's "Hold" into a word that could stay `data-line="out"`, which hid the text and made `canStart()` refuse every hold.

- Liquid letters (user decisions: melt together, readable goo at full, stretch with speed, liquid return, phones too but lighter): new `src/components/liquid/GooText.ts` (WebGL2: the 2D letter canvas uploaded each frame, separable blur at half resolution, thresholded composite with a small wobble), drawn over the letter canvas while `data-goo` is set; goo rises with the charge, fades out in the first 0.4s of the burst, and swells then falls to 0 on the return so the final frames hand off crisply. Letters stretch along their smoothed per-frame motion (up to 1.9x). Measured 60fps (median/p95 16.7ms) on a 4x throttled phone and desktop. Also fixed: the heading's comma looked longer on the canvas, because the real filtered words are clipped to their own box; sprites are now clipped the same way.

- Added `src/components/GravityHold.tsx` (the `PageIntro` child on `/about`) and the "About hero gravity hold" CSS in `globals.css` (`--gravity-charge` 3500ms, `--gravity-return` 2500ms).
- How it works: on press it measures every hero letter (Range rects), draws each distinct letter once into a sprite atlas, hides the real text (`data-gravity` on the hero) and draws sprites on one canvas each frame. The first version drew text with fillText every frame and ran at about 10fps on a throttled phone; the atlas brought it to 60fps (median and p95 16.7ms; the press frame is about 85ms at 4x CPU slowdown).
- The charge (revised after Jamie's feedback the same day): letters get evenly spread slots round a ring centred on the press point, each with its own radius and a random peel-off delay, and travel in polar coordinates so they spiral in and orbit; the first version rotated the text as one block, so sentences stayed together off to one side.
- User decisions: hold anywhere; every letter; surround the press point in a circle; letters separate; no circle at the centre; a 3.5s charge (was 2s); a slower spin and a stronger rumble from 35% (a smooth per-letter sway, gentle mid-charge, after "fidgety at 65%"); a new hold works mid-scatter (gathers the letters from where they are); a click does nothing (the effect starts after a still 220ms press).
- Crisp hand-off (Jamie saw a blurred copy and stray shards): atlas cells are padded (0.3em/0.2em, whole device pixels), separated by a gutter and clipped, so overhanging ink no longer spills into neighbours; the heading's `#text-rough` filter is baked into its sprites; letters at home are copied 1:1 at the real letters' edges (measured 0,0 offset). burst strength follows the charge; about 2s to full; the tooltip shows on every device across the hero, never over the header.
- Tests: "About hero: holding pulls the letters into a charge…" and "About hero: links in the gravity hero still work, and reduced motion turns the effect off".

### Home intro: draining water (2026-12-13)

- Added `src/components/IntroWater.tsx` (in `layout.tsx` after the header), `src/components/introState.ts` and the "Home intro" CSS in `globals.css`. The inline head script sets `data-intro="play"` on `<html>` on Home's first load of a tab session (sessionStorage `jv-intro-seen`), never under reduced motion. IntroWater runs `SweepWater` backwards over `--intro-duration` (1s): `draining`, then `clearing` at 30% (hero reveals and the portrait's load ripple start), then the attribute is removed and the GL context freed. Without WebGL2 a CSS band drains; if the script never runs, the cover fades out after 3s.
- User decisions: water drains away (not rises), once per visit, Home only, about 1s.
- Fix found on the way: the CSS build rewrites `900ms` as `.9s`, so `parseFloat` read the reveal hold under page transitions as 0.9ms. All duration tokens now go through `readCssMs` (`src/components/cssTime.ts`).
- Tests: "Home opens under water that drains away once per visit…" and "the Home intro is skipped under reduced motion and when landing on another page".

### Page transition: rising water (2026-12-13)

- Added `src/components/PageTransition.tsx` (React `<ViewTransition>` keyed by pathname, in `layout.tsx` inside `main`; its `onEnter` calls `playPageSweep()`) and `src/components/PageSweep.tsx`, with the CSS under "Page transition" in `globals.css`. Theme-coloured water rises from bottom to top over 0.9s and swallows the old page, which stays sharp until the water covers it. Then the water fades away over 0.35s to show the new page (about 1.25s; `--page-rise-duration`, `--page-sweep-duration`). The water has a U-shaped (upward parabola) surface with rolling waves, a slosh and a glowing rim, drawn by the WebGL2 shader `src/components/liquid/SweepWater.ts`. Without WebGL2 a CSS gradient band with the same U edge rises instead. The header is anchored. Reduced motion gives a 200ms crossfade. The new page's reveals are held hidden under the water and released at `--page-rise-duration`, so they play as the water clears (`ScrollRevealController` + `lines.hold` in `lineReveal.ts`; this also keeps the Contact email's fade-in after its label). The shader is set up on idle, draws only during a transition, and its canvas shrinks to 1×1 between transitions.
- User decisions: the header stays; the tone follows the theme; bottom-to-top with a U-shaped edge; liquid/watery to stay on theme (a rising water surface, drawn in WebGL); the water swallows the old page instead of the page fading first, and the new page appears as the water fades; a quick 0.35s fade after the sweep (0.6s felt slow); about 1.25s; crossfade under reduced motion. A fixed white wash → V flashlight beam → black version was tried and rejected.
- Tests: "rising water swallows the old page, then the new page shows, while the header stays put" and "under reduced motion pages only crossfade briefly".

### Smoothness pass and liquid Projects hero (2026-12-13)

- **Why:** the user found the site jittery in desktop Chrome (they switched browsers to get it smooth) and the CV pour jittery on phones, and asked for a bolder /projects hero like a cursor-following liquid wordmark. Smoothness on every device is their stated priority.
- **Text grain:** the live SVG grain filters (`#text-grain-strong/medium` in `layout.tsx`) are gone. Chrome re-rendered them on the CPU as the line reveal changed text, so scrolling dropped frames. Every device now uses the static speckle mask that phones already had (`--grain-mask` in `:root`). At the user's request, desktop display headings get their rough edges back, rougher (`#text-rough`). The filter sits on each revealing word (never the heading around them), so the edges show instantly and are never re-filtered while moving.
- **Home closing shimmer wall (user decisions, 2026-12-13):** "Got something worth building?" repeated in four static rows with one slow sweeping light; one word per row lights and stays lit, stepping down the rows to read "Got something worth building?" with one grey sentence before "Let's talk →" at the end of the last row; only "Let's talk →" links to Contact (since 2026-12-13; clicks on the repeats do nothing) (`ShimmerWall`, `.home-closing` / `.shimmer-*` in `globals.css`). It replaced the "Let's build something useful together." card and its marker underline.
- **Footer curtain reveal (user decisions):** the content slides up off a sticky footer (like summoner.studio). The footer is in the other theme's colours, compact, same content (a wavy top was tried and set aside for now) (`SiteFooter`, `FooterReveal`, `globals.css`).
- **Credentials hero rain (user decisions):** diagonal rain over the hero with water rising to 30%, then the rain stops; the water keeps a gentle swell (no scroll reaction). Blended with `difference`, so text it overlaps flips white↔black (`HeroRain`, `liquid/RainCanvas.ts`). Off under reduced motion.
- **Home hero lens (user decisions):** a small liquid blob follows the cursor over the Home hero and shows it in the opposite theme; over the photo the wall turns plain white/black and the person (cut out with the supplied `no-background-portrait.png`) shows in colour (`HomeLiquidLens`, `liquidBlob.ts`, `themeNegative.ts`, `portraitMatte.ts`). It drifts on phones and is off under reduced motion. The portrait's hover flashlight is removed.
- **Portrait ripple:** real water where WebGL2 exists (`WaterRipple.ts`): one slow wave (3.8s, was three rings) refracts the photo with a soft glint; a CSS ring is the fallback. Same colour band and flashlight.
- **GPU liquid:** `src/components/liquid/LiquidCanvas.ts` is a WebGL2 metaball renderer with no dependency (see `docs/ARCHITECTURE.md`). The CV pour draws with it (the SVG goo filter is now only the fallback), and the new hero uses it.
- **Projects hero:** `ProjectsHero` + `LiquidTitle`: a blob follows the pointer, and inside it shows `background-project.jpg` with the heading and description redrawn in contrasting ink, lined up at any window size. It drifts on phones (a tap pulls it), and it is off under reduced motion. Details are in `docs/DESIGN.md` (Projects).
- **Frame-time check:** a scratch Playwright script recorded rAF deltas with CPU throttling (4× desktop, 6× Pixel 7) against production builds of the old and new code; results are under Latest verification.

### Latest changes (2026-12-10 to 2026-12-12)

- **Case-study Screens (2026-12-10):** a Motion peek carousel of all ten screens (centre screen with dimmed neighbours, Previous/Next with "Start over" on the last screen, no autoplay), opening `GalleryViewer`. The viewer never scrolls. Phones drop the arrows and show wider peeks. The two exhibit posters moved inside Screens as a "From the exhibit" row.
- **Case-study story block (2026-12-10):** the problem, how it works, challenges and outcome sections share one switchable block (`CaseStory.tsx`): tabs on desktop, a compact +/− accordion on phones that keeps the opened heading in view (also on iOS). Closed topics use `hidden="until-found"`.
- **Tourly Yours copy (2026-12-10):** the story sections were rewritten and verified against the thesis codebase. The case-study Tech stack has 22 verified items in four rows ("Frontend & mobile", "Backend & APIs", "AI & maps", "Data, cloud & tools").
- **Focus rings (2026-12-10):** `html[data-focus-source]` tracks the last input. Clicks and taps never draw a focus box; keyboard Tab still does, including inside the viewers.
- **About key phrases (2026-12-10):** the hand-drawn underlines draw one at a time, and a page-colour strip uncovers them instead of a mask (Safari hid wrapped masked phrases).
- **README (2026-12-10)** added, linking the live site.
- **Credentials (2026-12-12):** certifications are a compact, unnumbered list with no count, logos or thumbnails. Each row has the title, issuer · date, the Certiport code and a "View ↗" pill that opens the certificate. Above 900px the heading and Certiport intro share the left column. "Expected graduation" is an unruled caption over its date.
- **Copy email (2026-12-12, standing rule):** the address never changes. The copy icon morphs into a check and a small "Copied" tag fades in beside it (replaced the "Copied!" text swap). Contact dropped the "Email · click to copy" label; a muted copy icon after the address signals it.
- **Full-screen first sections (2026-12-12):** Projects, Credentials and Contact now fill the first screen with a "Scroll to explore" cue, like Home and About. The user calls each page's first section the "hero". Sections after the hero use `clamp(66px, 9vw, 130px)` padding.
- **/projects card (2026-12-12):** the desktop picker is "← 01/06 Landing →" (replacing the dots). Autoplay is every 3.2s, and the → arrow fills in time with it. On phones the card stacks (screenshot carousel without picker or pill, then facts, then "Read the case study →"). The CTA arrow is → (internal link).
- **Analytics (2026-12-12):** `@vercel/analytics` `<Analytics />` renders beside Speed Insights in the root layout. Confirmed loading on the live site.

- The project is a static-first Next.js 16.5 App Router site using React 19.3, strict TypeScript, Tailwind CSS 4, and custom global CSS.
- Implemented routes: `/`, `/about`, `/projects`, `/projects/tourly-yours`, `/credentials`, and `/contact`.
- The Home hero, colour-flashlight portrait, responsive header/menu, theme persistence, scroll reveals, About CV stack, project index, detailed Tourly Yours case study, credentials, contact page, footer, metadata, sitemap, and robots file are present.
- Tourly Yours is the published capstone case study. Its approved landing, traveler-dashboard, and login screenshots are integrated. Public copy accurately separates Johanne's web/backend/API work from the team-developed mobile application.
- The Home Tourly Yours feature fits into one desktop frame below the header and stacks naturally on mobile. Its lower rail shows verified system scope: 8 core modules, 4 user roles, and 2 applications.
- Public project messaging emphasizes product craft, engineering decisions, and system depth rather than the number of published projects.
- Product film (2026-12-09): a silent 25s Tourly Yours walkthrough (`ProjectFilm.tsx`, encodes in `public/assets/videos/`, master in git-ignored `public/assets/vids/`). The case study uses a split hero (text left, film + chapter rail right, Expand dialog); Home's featured preview plays the film. See DESIGN.md "Product film". The case-study gallery is a 10-screen journey (`GalleryViewer.tsx`, Previous/Next viewer), the project and research posters sit side by side in "Exhibit posters", and the `/projects` carousel has 6 screens. Web copies are 3200×1814 WebP (posters 1600w); 8K masters and poster PNGs live in git-ignored `assets-source/tourly-8k/`. The unused social `iconSrc` fields were removed with the deleted logo PNGs. Same day, the two Itinerary-step screens (`itinerary-result.webp`, `itinerary-stops.webp`) were replaced with the user's new captures (masters `new-generated-itinerary*.png` in `assets-source/tourly-8k/`). Later they were renamed `itinerary-result-v2.webp` / `itinerary-stops-v2.webp`, because the in-place swap kept old optimized copies cached under the old URLs. When replacing an image, always give it a new filename. The film was also replaced with the user's updated cut, re-encoded silent at 1080p60 CRF 18 (~18.7 MB) and 720p60 (~6 MB) to keep quality; chapter times are unchanged.
- The `/projects` capstone preview (Home until 2026-12-09) is a Motion carousel in `InteractiveProjectPreview.tsx`.
  - The dots are clickable buttons, with Left/Right arrow-key support.
  - It autoplays every 2.4s while in view on all devices, pauses while hovered, and swipe works on touch.
  - A manual choice stops autoplay until the card leaves view.
  - The card doesn't lift on hover, and the CTA lights only on its own hover.
  - The CTA pill is the screen picker's twin (2026-12-07): 30px tall, at the same edge offset (bottoms aligned on desktop), with a slightly brighter border. On phones it stays top-right at the same height.
  - The label and CTA drop the body text-shadow texture so they stay crisp.
  - Screens change with a 600ms full-width swipe (next from the right, previous from the left). By user decision it plays even under reduced motion (`MotionConfig reducedMotion="never"`).
  - Motion 14.14.0 is pinned; `AGENTS.md` and `ARCHITECTURE.md` allow it for this carousel only.
- In-page "/0x · Page" labels were removed from every page; the header already shows them. The About heading is now "Hi, I'm Johanne." `WordCascade` now renders real spaces between words, which fixes copied text and screen-reader output.
- The About intro is now `PageIntro` with a lead paragraph (`.page-description`). The oversized `.manifesto-section` statement and its CSS were removed.
- About intro: "Hi, I'm Jamie." (nickname confirmed). `PageIntro` gained `facts` and `fill` props for a full-screen intro with a facts rail and scroll cue. The lead is longer and includes the specialization and the certification count, computed from data. Background was rewritten and adds the TICAP leadership role from the CV. `.page-description` is brighter and slightly larger on every page.
- **CV section (2026-12-06; superseded 2026-12-08 by the type-led CV row below):** replaced the 1,100px paper stage and "One page, ready to download." heading with a compact CV strip (`CvPaperStack.tsx`): small paper thumbnail, "One-page CV" plus a summary matching the PDF, Download PDF / View CV. Section is about 380px on desktop; the phone name overflow is gone. The strip is now full width with no "CV" label, and "View CV" opens `CvViewer.tsx`: a dialog where a watery stream flows from the button into a container that fills up to reveal `public/assets/images/VENTURA_CV_2026.jpg`. **Re-export that JPG whenever the CV PDF changes.**
- **CV viewer refinements (2026-12-06/07):**
  - The trigger reads "View CV" with a looping liquid wavy underline. The idle drop was removed at the user's request.
  - The pour starts from under the arrow.
  - The popup has 4 teardrop drips; the 3rd is a medium drip.
  - The popup title "Johanne Ventura — CV" is visually hidden but kept as the dialog's accessible name. The toolbar shows only Download PDF and Close, right-aligned.
  - iOS fill performance was improved: SVG clip, bounded goo filter, page grain paused while the viewer is open, no backdrop blur on touch.
  - The strip copy reads "Education, skills, capstone project, certifications, and leadership on one page."
- **Footer redesign (2026-12-07, `SiteFooter.tsx`):**
  - The availability line is the large lead, under "Currently", with no status dot; the green pulse was removed at the user's request.
  - The email below it is a copy button with a small copy icon.
  - Explore and Elsewhere are grouped on the right on desktop and side by side on phones. The links scale gently with viewport width. (A grid-aligned layout was tried on 2026-12-07; the user kept the right-aligned one.)
  - A meta row reads "© year · name · location" plus "Back to top" (an SVG arrow), above VENTURA. On phones its parts stack.
  - Label, statement, and email share one left edge.
- **Email copy rule (2026-12-07, standing user decision):**
  - Every email reference copies to the clipboard via `CopyEmailButton` (feedback changed 2026-12-12: see Latest changes) (hero, footer, contact page). There are no `mailto:` links anywhere.
  - The button keeps its width while "Copied!" shows; the hidden sizer span is `.copy-email-sizer`.
  - A test asserts there is no `a[href^="mailto:"]` on any route.
- **Theme toggle (2026-12-07):** a bold SVG sun shows in dark mode and a solid moon in light mode (`SunIcon`/`MoonIcon` in `Icon.tsx`). They are chosen from `html[data-theme]`, so nothing flashes on load, and swap with a rotate/fade (instant under reduced motion). The icon sits close to the "THEME" label.
- **Open item:** ask the user which hobbies to add in an "Outside of code" section on About.
- Mobile pass (2026-12-06):
  - `Icon.tsx` SVG arrows replace all ↗ → ↓ × characters.
  - `ScrollRevealController` sets `data-settled` after each reveal, and coarse-pointer CSS keeps the grain filter off until then.
  - No word blur and no preview-pill backdrop blur on touch.
  - The noise overlay is promoted to its own layer.
  - Portrait filters moved to CSS, fixing the iOS colour-by-default bug, which was verified in Playwright WebKit (installed).
  - Headless Chromium frame timing can't show the iOS gain (0% dropped before and after), so the real-device check is still needed.
  - The hero "Email" is now a copy button (`CopyEmailButton.tsx`). It copies the address and shows "Copied!" for 1.6s, with a screen-reader status message and a selection fallback.
  - The reveal controller re-schedules settling for elements already revealed by an earlier mount.
- The dashboard screenshot caption no longer mentions test accounts, by user decision. It neutrally describes the screen and makes no claim about the numbers.
- Copy redundancy pass (2026-12-06):
  - Repeated mentions were cut: the shared API, user roles, education, availability and AI queue details.
  - The case-study "What shipped" results and the Outcome repository paragraph were removed; `results` stays optional in the type for future real outcomes.
  - Labels that echoed their headings were fixed: About "Skills", Credentials "Education" and the Credentials description.
  - The Contact pending note no longer repeats the email.
  - Unused `.availability`, `.cv-stage-hint` and `.case-caution` CSS was removed.
- The portrait is now a colour flashlight (`FlashlightPortrait.tsx`), replacing the scratch interaction and its in-photo social dock (2026-12-06). The old scratch CSS and component were removed.
  - Clicking, tapping or pressing Enter/Space drops a water-droplet ripple: a drop and three white rings. The rings are slower and more realistic (2.6s, staggered 0/280/560ms). Each carries a ~40px colour band. Touched areas hold colour about 0.7s, then fade linearly to grey over 2s, using a quarter-resolution mask on a third `.portrait-wave` canvas. There is no full-colour toggle. The ripple plays even under reduced motion, by user decision.
  - The corner toggle was removed. The photo is `role="button"` with a focus ring.
- Round 5 (2026-12-06):
  - The featured label reads "Featured project".
  - The picker is a slim pill, and the mobile CTA sits top-right.
  - Reveals are direction-aware (`data-reveal-from`, with reversed `--word-index`/`--word-count` stagger).
  - "Full-Stack Developer" and "CV" naming are used throughout, with consistent role names in the case study.
  - Fixed an autoplay bug: the IntersectionObserver callback read only the first batched entry, so roughly 1 in 4 loads never started autoplay.
- **Line-by-line text reveal (2026-12-07, user decision):**
  - All text in `main` and the footer, labels included, reveals one visual line at a time as each line reaches the enter line. It is a fade and 16px lift, replays, and returns from above.
  - Implemented in `src/components/lineReveal.ts` and driven by `ScrollRevealController`. Words become `<line-word class="reveal-lw">` elements with real spaces between them.
  - Block-level `data-reveal="copy"`/`"label"` was removed from text. Case-study screenshots now use `data-reveal="media"` on the image link.
  - Headlines reveal line by line too (user follow-up, 2026-12-07). `WordCascade` now renders plain `.reveal-line` rows and no longer has its own word animation. Big headlines lift by `max(16px, 0.25em)`.
  - VENTURA, the carousel, tech-stack rows, buttons, the contact form and the scroll cue are untouched.
  - Text that a client component re-renders must not be split. Mark new islands with `data-line-reveal="off"`.
  - Verified: text and every block height are identical to the JS-off render on all routes at 1440, 1280 and Pixel 7.
- Scroll reveals replay. `ScrollRevealController.tsx` uses an enter observer and an exit observer, with a settle re-check for stale exit reports and a page-end guard. Under reduced motion they replay as opacity-only fades, via `data-reveal-motion="reduced"`.
- Dev-PC note: Windows "Animation effects" is **off** on this machine, so Chromium reports `prefers-reduced-motion: reduce` and the site intentionally drops autoplay, scroll reveals and hover movement. To see the full motion, turn on Settings → Accessibility → Visual effects → Animation effects.
- Home review fixes (2026-12-06):
  - The scroll-reveal trigger moved from the viewport midpoint to the bottom 12%, with shorter, lighter animations and an end-of-page guard. The footer and `VENTURA` had previously never appeared.
  - The hero shows a visible LinkedIn/GitHub/Instagram/Email row. The scratch hint is brighter and "Reveal details" is a pill inside the portrait.
  - The hero name no longer overlaps the portrait.
  - The mobile closing card no longer clips.
  - Fact labels sit on one line, with larger detail text.
  - The previously undefined `--line-strong` token is now defined.
  - Small-text grain is lighter.
- Footer headings `Currently`, `Explore`, and `Elsewhere` are intentionally crisp and texture-free; footer links retain a light texture. The Home "Stack", "Featured project" and "My role" labels and the closing "Start a conversation" button are crisp too, as are the menu overlay's "Based in" and "Currently" labels and About's "Background" and "Skills" labels, and the "View my capstone project" link at the end of About and Credentials (user request, 2026-12-07).
- **Home closing band (2026-12-07, user decision):** the "Next step" label was removed, and the headline starts at the card's left edge (`.home-contact-band { grid-template-columns: minmax(0, 1fr) auto; }`). The user compared it with keeping the indented layout and chose this one.
- **Light-mode grain and shadows (2026-12-09, user decisions):** dark mode's `.site-frame::after` grain overlay is unchanged; the user asked that it stay exactly as it was. Light mode hides it (`content: none`) and uses `--page-grain` (fine dark-speck SVG tile, rect opacity .13; dark sets it to `none`) as a background on `.site-frame` and `.site-header`, so media is never covered. Light mode also overrides `.project-preview-frame`, `.case-film-frame` and `.case-poster-frame` with a short shadow: the dark 64px-blur shadow was clipped into a grey box under the film's chapter rail.
- **Case-study Tech stack and headings (2026-12-09, user decision):** `Project.technologies` is now `SkillGroup[]` (4 groups; 22 items since 2026-12-10) and renders with `TechStack variant="band"`, like Home. `.case-tech-list` was removed. `.case-section-head` is no longer `position: sticky`.
- **Case-study Results (2026-12-09, user decision):** the tiny `micro-label` became a `WordCascade` h2 in `.case-section-head`. `.case-results-band` uses the `.case-section` grid (heading left, figures right) with a 2-column ruled `dl`. The class name is kept so section indices in tests don't shift.
- **Home film preview (2026-12-09, user decision):** the bottom-left chapter/pause pill was removed. `ProjectFilm` preview now renders a full-frame `.project-film-hit` button (click or tap to pause/play, with a centred `.project-film-flash` icon that clears on `animationend`) and a separate CTA `<Link>`, which is the only navigation. A persistent Play badge (`data-cue="play"`) shows under reduced motion or when autoplay is blocked.
- **Marker underline (2026-12-09, user decision):** a hand-drawn CSS marker stroke draws under "useful" in the closing headline once its line reveals, and replays with it. The markup is in `src/app/page.tsx`, which passes a ReactNode line to `WordCascade`; the styles are the `.marker-*` rules in `globals.css`. Under reduced motion the stroke shows without the draw. On 2026-12-09 the line got its own gap (`.marker-word { margin-bottom: 0.2em }`) after the user said the stroke crowded the text on phones, and the dash became `1 2` with offset `1.5`, which removed the two dots that showed before the draw.
- **Reveal units (2026-12-09, user decision):** `lineReveal.ts` now also reveals arrow icons, the copy-email button, back-to-top and the CV heading's arrow and wavy line with their line (`data-line-unit` / `svg.icon` → `.reveal-unit`), and link underlines fade in with their words. `.button` pill icons stay static. A unit's first hide is instant (no transition), so units already on screen, like the Contact email after navigating there, really fade in instead of reversing a half-started fade-out. Tests: "icons, the email and underlines reveal with their line" and "the Contact email fades in after its label when navigating there".
- **/projects intro (2026-12-07, user decision):** the line under "Work, decisions, and systems." is now general rather than about one project: "What I've built, the decisions behind it, and how the pieces fit together."
- **/credentials intro (2026-12-07, user decision):** headline "Always learning. Always building." kept; the subline is now first-person to match /projects: "Where I'm studying, and the certifications I've earned along the way." (was "Education and industry certifications."; the SEO meta description is unchanged).
- **/contact hero (2026-12-07, user decision):** wording "Got an opportunity in mind? / Let's talk it through." kept. The headline is smaller and wider (`max-width: 18ch`, `clamp(2.6rem, 6.2vw, 6.6rem)`, capped at `100cqi / 7.5` so "Opportunity" always fits): it's 4 lines on desktop instead of 5, and the email is now above the fold at 1280×720 and up. The email sizes to fit on one line on desktop (`.contact-email-row` is an inline-size container). On phones it breaks only before "@": `CopyEmailButton` inserts a `<wbr>` before "@" in any label, and `.contact-email-copy` uses `overflow-wrap: normal`.
- **Deployed (2026-12-07):** public repo https://github.com/notblinkzzz/portfolio (owner and sole contributor notblinkzzz; per user decision, commits carry no Claude co-author line). It's imported into Vercel (Hobby, team "jamie's projects", project `jamieventura`) and live at https://jamieventura.vercel.app. Production env vars: `NEXT_PUBLIC_FORMSPREE_FORM_ID=xbgyjqzg` and `NEXT_PUBLIC_SITE_URL=https://jamieventura.vercel.app`. All six routes, the sitemap and robots returned 200 after the first deploy. Each push to `main` redeploys automatically. **Verified 2026-12-07:** a real submission from the live /contact page reached the user's inbox. Formspree's free plan has no domain restriction; spam protection comes from Formshield (on) and the site's honeypot. Formspree CAPTCHA stays disabled, because the site submits via fetch and would need matching integration.
- **Mobile speed: no SVG text grain on touch devices (2026-12-07, user decision):**
  - **Cause:** the user reported taps (menu, theme) taking about 1 s on their iPhone and text reveals stuttering. The SVG grain filter on nearly all text is redrawn on the main processor (not the graphics card) on phones whenever anything changes, and the old "re-apply grain after a reveal settles" rule added a repaint per paragraph.
  - **How it works now:** grain is routed through `--grain-strong` and `--grain-medium` (the SVG filters) plus `--grain-mask` (`none`). Under `(hover: none) and (pointer: coarse)` (iPhone **and** Android) both filters become `none`, `body` text-shadow is `none` (crisp body copy), and `--grain-mask` becomes a static 180px `feTurbulence` speckle image (alpha = 4 − 1.6·(r+g+b)). Display headings, menu words and other strong-grain type keep a printed look via `mask-image`, which is rasterized once. Desktop is unchanged.
  - **WebKit benchmark** (iPhone 13 emulation; live site before vs local production build after):

    | | Before | After |
    |---|---|---|
    | Theme toggle, /about | ~585 ms | ~225 ms |
    | Menu open, /about | ~715 ms | ~250 ms |
    | Theme toggle, / | ~690 ms | ~270 ms |
    | Menu open, / | ~900 ms | ~310 ms |

    The worst scroll frame on /about fell from 246 ms to 97 ms.
- **Home hero kicker on phones (2026-12-07, user decision):** at ≤680px the two corner labels (where the location used to be forced to wrap by `max-width: 14ch`) became one left-aligned caption, "Full-Stack Developer · Metro Manila, PH", 28px above the name. It can wrap only at the dot. The short form is a fixed string in `src/app/page.tsx`. Desktop and tablet keep the two corners with the full "Metro Manila, Philippines".
- **Project preview on phones (2026-12-07, user decision):** at ≤680px the screenshot shows whole at its native ratio (~2:1 then; ~16:9 since the 2026-12-08 screenshots), replacing the 4/3 crop. The screen picker and "View capstone project" sit in a row below it on the page canvas and follow the theme. The frame look now lives on `.project-preview-frame` inside the link. Desktop and tablet are unchanged.
- **CV viewer focus (2026-12-07):** `showModal()` used to focus Download PDF, which showed a focus box on phones. A pointer or touch open now focuses the dialog itself (no ring); a keyboard open focuses Close. On close, focus returns to View CV without a ring when it was opened by tap or click (`data-quiet-focus`, cleared on blur or keydown).
- **Certiport link (2026-12-07):** the `verify.certiport.com` link in the credentials intro dropped the button-style `text-link` class (uppercase, bold, underline that collided with the next line on phones). It now uses the plain inline underline in `.cert-intro a`.
- **Contact form on phones (2026-12-07, user decision):**
  - The redundant "Message" micro-label above "Or send a message." was removed.
  - Below 900px and on touch screens, the fields are softly filled rounded boxes (1px `--line-strong` border, 12px radius, no placeholders). Focus brightens the border to `--ink` and adds a soft ring.
  - Send message keeps its natural width. The empty status live region collapses, so the privacy note sits about 14px under the button.
  - Desktop keeps the minimal underline fields.
  - The email stays on two lines, breaking before "@".
- **Stack treatment (2026-12-07, user decision):** the home "What I build with" band and the About stack stay as wrapped groups on phones, so every skill is visible. Only the projects card's compact Stack row uses the sideways swipe strip.
- **Header controls (2026-12-07, user decision):** at every size the theme switch is its own borderless 40px icon button (circle outline removed at the user's request), placed first (theme, Home, Menu), so it no longer sits between two links. The visible "Theme" word was dropped; the accessible name "Toggle color theme" stays. Home and Menu have at least 44×44 tap areas, 14px apart on phones.
- **Credential logos on phones (2026-12-07; superseded 2026-12-12, logos removed):** at ≤480px the issuer chip shrinks to a 72×32 badge beside the title, instead of taking its own row. The certificate image still spans the full width below. Tablet and desktop keep the 96/112px chip.
- **CV pour performance (2026-12-07):** same look and timing, less work per frame:
  - The drop and stream are one `<path>` built from circle arcs, replacing 142 circles (about 420 attribute writes per frame down to 1).
  - Drawing runs in Motion's frame loop (`frame.render`), after the tweens update.
  - The page-grain pause (`data-cv-viewer`) is set before the first frame and cleared after close, instead of mid-animation.
  - The empty liquid isn't redrawn.
  - Measured in Chromium: script and style time per open/close dropped about 25%. The rest is the goo filter's rasterization, which can't drop further without changing the look.
- **Case study restructure (2026-12-07, user decisions):**
  - Screens moved right after the intro.
  - The six narrative sections were regrouped into four, with the user's paragraphs unchanged.
  - A Results band shows the CV's own figures: 4.57/5.00 from 50 participants, and 128 unique API routes. The routes label says "in the platform's shared backend", matching the CV's scope.
  - Section headings sit sticky in the left column on desktop.
  - Role is on its own line, and the Access fact and `sourceNote` field were removed.
  - The closing CTA is the shared `.inline-cta` row.
  - The unused `results` list and `.case-footer` styles were removed.
- **Case study intro and gallery (2026-12-07, user decisions):**
  - The facts row is replaced by one meta line under the title, "Four-person capstone team · 2025–2026 · Complete" (`.case-meta`). The hero spacing is tightened so the meta line and "My role" fit the first screen at 1440×900 and 1910×956 (a test checks this).
  - Gallery: on desktop the landing page takes 2/3 width, with the dashboard and sign-in stacked at 1/3. Phones show a single column.
  - Each screenshot sits in a minimal browser-window frame (a 26px bar with three dots). An "Expand ↗" pill appears on hover/focus and always shows on touch screens.
  - Clicking a screenshot opens the full image in an in-page dialog instead of linking to the file. `ImageViewer.tsx` is the shared viewer (native `<dialog>`, Escape/backdrop/Close, focus return), and `CertificationViewer` is now a thin wrapper around it. Screenshots use the wide variant (`data-wide`, up to 1500px).
  - The Results band keeps plain numbers.
- **Case study full-screen intro and tighter sections (2026-12-07, user decisions):**
  - On desktop (above 680px) the intro fills the screen below the header. The summary and role sit centred in the space, and the shared "Scroll to explore" cue (`ScrollCue`, now with an `href` prop) jumps to `#screens`. Phones keep their natural height. The "My role" text stays bright: the user asked whether it was too bright and chose to keep it.
  - The Screens section keeps its crisp "Screens" label (briefly removed, then restored by user decision) and fits one desktop screen: one-line heading "A look inside." (renamed from "The platform in use." by user decision, since "in use" implied live adoption), tighter padding, and the gallery width capped at `max(720px, calc(260svh - 900px))` (retuned 2026-12-08 for the 16:9 shots). A test checks 1910×956, 1440×900 and 1280×800.
  - "What I built" rows have a bold label column (Web app, REST API, AI itineraries, Shared API, Integrations) with the sentence in muted grey. `contributions` is now `{ label, text }[]`, and the sentences are unchanged in résumé voice (the user kept it over first person).
  - The "Screens" and "Results" labels are crisp (no grain filter or inherited text-shadow).
- **About CV row (2026-12-08, user request):**
  - The illustrated paper thumbnail card is gone. `CvPaperStack.tsx` was renamed to `CvStrip.tsx`.
  - It's now a type-led row on the skills grid (0.8fr / 1.2fr): the display heading "One-page CV" on the left, lined up with "Tools I work with"; the muted summary and the actions on the right, aligned to the bottom.
  - Download PDF is now a plain text link, followed by View CV. The `cv-pending` fallback is kept.
  - The paper-stack entrance, the hover lift and the card CSS were removed. One column at 900px and below.
  - There is no label above the heading. The spec asked for "Résumé", but the site uses "CV" naming only and the user chose no label.
  - The `CvViewer` pour is unchanged and still starts from the View CV arrow.
- **CV heading opens the viewer (2026-12-08, user decisions):**
  - The user wanted View CV to catch the eye when the row scrolls in, so "ONE-PAGE CV ↗" is now the trigger. `CvViewer` gained `variant="heading"`: an invisible button stretched over the h2, keeping the "View CV" name visually hidden. The h2 keeps the name "One-page CV".
  - The heading has a large arrow and a larger wave underline (`ripplePath(2.2, 44)` with `--ripple-shift`). Download PDF stays a small text link on the right.
  - On first entry an `IntersectionObserver` (60%) sets `data-surge="play"`: the drop falls (700ms), then the wave swells (1s). `animationend` of `cv-swell` sets `done`, so it plays once per page load. It plays under reduced motion too, like the ripple.
  - The pour logic is unchanged; its anchor sits under the big arrow.
- **New Tourly Yours screenshots (2026-12-08, user request):**
  - The landing, dashboard and sign-in images were replaced with the user's 8K re-captures: `public/assets/images/landing-page.png`, `dashboard.png` and `login.png`.
  - The user chose web copies: each is cropped 60px on the right to remove the browser scrollbar (done on all three so they share one ratio) and resized to 3200×1814 PNG, about 4 MB each.
  - The 8K originals live in `assets-source/tourly-8k/`, which is git-ignored (about 92 MB). Re-export from there if needed.
  - The old `Landing-page.jpg`, `Home-page-traveler.png` and `Login-page.png` were removed. Captions and alt text are unchanged; it's the same screens.
  - The carousel frame ratio is now 3200 / 1814. The case-study gallery cap was retuned so the Screens section still fits one screen at 1280×800 through 2560×1300.
- **CV surge delay and hover fix (2026-12-08, user request):**
  - The drop now waits until the row has been in view for 2 continuous seconds (`SURGE_DELAY_MS`). Scrolling away earlier re-arms it.
  - The wave used to stall for a moment on hover: switching CSS `animation-duration` from 3.2s to 1.8s mid-loop jumped its phase. Hover and keyboard focus now call `updatePlaybackRate(3.2 / 1.8)` on the ripple's CSS animation, which keeps its position. The CSS hover-duration rules were removed. A test checks that the wave keeps moving forward while hovered.
  - The 01–06 section numbers were removed (the screenshot captions keep 01–03). Above 900px the section columns are 1fr/2fr, and body text is capped at about 70ch.
  - The About scroll cue used to point at `#featured-work`, which exists only on Home. It now jumps to `#background`.
  - The "double line" the user saw under the header was the section's own top rule at that scroll position, not a duplicate border, so it was left as is.
- **Menu on touch devices (2026-12-07, user decision):** "Press Esc to close" is hidden under `(hover: none) and (pointer: coarse)` and still shows on desktop. "Based in / Currently" stays anchored to the bottom of the menu (the user considered moving it under the links and chose the bottom).
- **VENTURA footer word removed for now (2026-12-07, user request):** the `<p className="footer-word" aria-label="Ventura" data-reveal="heading">VENTURA</p>` line after `.footer-meta` in `SiteFooter.tsx` is gone; its CSS is kept. **To restore** (the user may say "bring back ventura footer"): re-add that line as the footer's last child, and change the footer test back to asserting `.footer-word` has opacity 1.
- **Contact email underline (2026-12-07, user report):** the full-width `border-bottom` on `.contact-email-copy` overshot the text and cut through "@gmail" when wrapped on phones. It's replaced by a text underline on `.copy-email-text` (thickness 0.05em, offset 0.1em, skip-ink), which follows each wrapped line and matches the text width. The button's line-height is now 1.08.
- **Mobile footer end (2026-12-07, user decision):** at ≤680px the © line and location (two lines) sit on the left of one row, with a round 44px ↑ "Back to top" button on the right (text visually hidden; still the link's name). The gap above the divider is tightened to 32px. Desktop is unchanged. Root metadata sets `formatDetection` (telephone, address and email off), because iOS was turning the footer name and location into dotted-underlined map links.
- **Vercel Speed Insights (2026-12-07, user request):** `@vercel/speed-insights` is installed, and `<SpeedInsights />` is rendered at the end of `<body>` in `src/app/layout.tsx`. It collects anonymous Core Web Vitals on Vercel deployments only and does nothing in local dev.
- **/contact form kept (2026-12-07, user decision):** the form stays as the alternative to the copy-email button, under the heading "Or send a message.". Its "Message" section label and the Name, Email and Message field labels are crisp.
- **Formspree connected locally (2026-12-07; production verified the same day, see Deployed):** form ID `xbgyjqzg` (public, not a secret) is in `.env.local`, which git ignores. One real test submission from local dev returned success; the user still needs to confirm it arrived in their inbox. When configured, the privacy note reads "Formspree processes your name, email, and message so I can reply." Tests never submit for real: the configured-form test mocks `formspree.io` (success, and a 500 error that falls back to the email); the unconfigured test skips while the ID is set. The Vercel variable is set and a live submission was verified.
- **/contact hero layout (2026-12-07, user decision, "one left edge"; label replaced by a copy icon 2026-12-12):** the headline no longer auto-centres (`margin: 0`). The headline, a small crisp label "Email · click to copy" (reads "tap to copy" under `hover: none`; it replaces the old "E:"), and the email stack on the page margin shared with the sections below. The email is smaller than the headline (`min(clamp(2rem, 4vw, 4.4rem), 100cqi / 18.6)`) and its underline matches the text width. The hero has less top padding (`clamp(48px, 7vw, 110px)`); `.not-found` is unchanged.
- **Closing CTA wording (2026-12-07, user decision):** the About and Credentials closing link reads "View my capstone project" (was "View the capstone project"); the carousel pill keeps its compact "View capstone project".
- **Menu word size (2026-12-07, user decision):** "CREDENTIALS" overflowed the open menu on phones (and slightly at about 600 and 768px), causing sideways scroll. All five words now scale together so the longest fits: `.site-navigation` is an inline-size container with `overflow-x: clip`, and the word size is `min(<previous clamp>, (100cqi − 104px) / 7.3)` (mobile: `− 64px`). It's unchanged at 900px and wider; about 41px instead of 51px on a 393px phone.
- **/credentials education + labels (2026-12-07, user decision):** degree and specialization merged into one ink-coloured lede, "Bachelor of Science in Information Technology, specializing in Web and Mobile Application." ("Application" singular as the user wrote it; `site.ts` `program` is now the full degree name). The Specialization fact is gone; Expected graduation is a single ruled label | value row (same pattern as the project card facts). "Education", "Certifications" (the "· 08" count removed), "Expected graduation", its date, and "Verification code" are crisp; `.cert-verify` drops the paragraph grain (a parent filter would blur the label) and the grain moves onto `.cert-code`.
- **/projects card (2026-12-07, user decision):** the Tourly Yours entry is a one-screen card (`.project-card` in `src/app/projects/page.tsx`).
  - Left side: "01 / Capstone", the title at a moderate size, the summary, then a facts list (Role, Period, Team, Status, Stack) and "Read the case study →".
  - Right side: the shared carousel at about 53% width.
  - Stack tags come from `project.stackHighlights`: all 14 technologies without versions, by user decision. Exact versions stay in the case study.
  - The stack wraps onto as many lines as it needs so every item is visible (2026-12-09, user request); the old sideways `StackScroller` was removed.
  - The access note was dropped here; it remains in the case-study hero.
  - Labels and the CTA are crisp. At 900px and below the card is a single column with the preview last.
- **Portrait load ripple (2026-12-07, user decision):** the first-view light pulse at the face was replaced by an automatic water ripple. It drops at the centre-right (72% / 50%) of the portrait about 350ms after the photo is painted and at least half in view, on every load. It plays under reduced motion too. It is skipped if the pointer is already on the photo or a ripple is running. On phones the portrait is below the fold, so the ripple plays when you scroll to it.
- Verification after the home review (2026-12-06): lint, typecheck, Playwright 57 passed / 5 device-specific skips (62 total), and `npm run build` (12 static pages) all passed. Scripted screenshots at 1440×900, 1280×720 and Pixel 7, plus carousel frames on `/` and `/projects`, were checked.
- `/credentials` (2026-12-06; list redesigned 2026-12-12, see Latest changes) publishes eight verified certifications, newest first. Each row has a native-colour issuer logo on an off-white chip, the title, issuer, `<time>` date, and the Certiport verification code linking to verify.certiport.com. A certificate thumbnail opens the full image in a native `<dialog>` (`src/components/CertificationViewer.tsx`). Data lives in `src/content/site.ts`; assets were renamed to kebab-case under `public/assets/images/certifications/` and `.../logos/`.
- Contact copy is aimed at recruiters: the form heading reads "Or send a message." (two lines on desktop; was "Email works best." until 2026-12-07), and while the form is unconfigured the note says "The form is coming soon." (the contact email above it is a copy button, not a mailto link).
- Copy pass and stack (2026-12-06):
  - All public copy is first person.
  - The hero uses `siteProfile.pitch`.
  - A grouped tech-stack band (`src/components/TechStack.tsx`, data in `siteProfile.skills`) sits between the hero and Tourly Yours, and the same list replaces About's old numbered skills.
  - Internal-sounding labels such as "What is confirmed" and "Confirmed tools" were rewritten.
  - Verification: lint, typecheck, Playwright 64 passed / 6 device-specific skips, and a production build.
- Verification after the certifications change (2026-12-06): lint, typecheck, Playwright 48/48 (four new certification and dialog tests on both projects), and `npm run build` (12 static pages) all passed. Chromium screenshots were checked in dark and light themes at 1440px and on Pixel 7, with the dialog both open and closed.
- The contact form is disabled ("The form is coming soon.") whenever no Formspree form ID is set; locally it is now configured (see the 2026-12-07 Formspree bullet).

## Files involved

### Project rules and product decisions

- `AGENTS.md` — binding workspace instructions.
- `docs/PRD.md` — product scope, audience, requirements, and acceptance criteria.
- `docs/ARCHITECTURE.md` — Next.js structure, content model, client islands, contact flow, and deployment target.
- `docs/DESIGN.md` — visual system, responsive behavior, and interaction specifications.
- `docs/MEMORY.md` — confirmed facts, approved decisions, open items, and milestones.
- `docs/SETUP.md` — local setup, environment variables, and release checklist.

### Main implementation

- `src/app/page.tsx` — Home hero, featured Tourly Yours section, and the closing shimmer wall (`ShimmerWall`).
- `src/app/globals.css` — design tokens, responsive layouts, grain, reveal animations, portrait/CV styles, footer treatment, and capstone-preview animation.
- `src/components/ProjectPreview.tsx` — server-rendered carousel slides, slide labels, dots, and CTA.
- `src/components/InteractiveProjectPreview.tsx` — /projects Motion carousel ("← 01/06 Landing →" picker, timed arrow, 3.2s autoplay, swipe, reduced-motion handling).
- `src/components/ProjectFilm.tsx` — product film (Home preview and case-study hero with chapters).
- `src/components/GalleryViewer.tsx` and `src/components/CaseStory.tsx` — case-study Screens carousel/viewer and the switchable story block.
- `src/components/CopyEmailButton.tsx`, `CvStrip.tsx`, `CvViewer.tsx`, `ScrollCue.tsx`, `PageIntro.tsx` — copy-email, CV row and pour, scroll cue, page intros.
- `src/components/FlashlightPortrait.tsx` — greyscale portrait with a pointer-following colour light, water-droplet click ripple whose rings carry bands of colour, an automatic first-view ripple at the centre-right, and the photo itself as a focusable control.
- `src/components/SiteHeader.tsx` and `src/components/SiteFooter.tsx` — navigation, menu, route context, and footer.
- `src/content/projects.ts` and `src/content/site.ts` — authoritative public portfolio copy and links.
- `src/types/content.ts` — strict content schemas.

### Assets and verification

- `public/assets/images/` — approved portrait, Tourly Yours screenshots, and social icons.
- `public/assets/documents/VENTURA_CV_2026.pdf` — downloadable public CV.
- CV PDF replaced 2026-12-09 with the user-supplied `VENTURA_CV_2026.pdf` (adds a Portfolio link); the viewer image was re-rendered to `VENTURA_CV_2026-v2.jpg`. The old `johanne-ventura-cv.pdf` and `VENTURA_CV_2026.jpg` were removed.
- `tests/portfolio.spec.ts` — responsive, accessibility, content, portrait, project-preview, and reduced-motion browser coverage.
- `package.json` — local scripts: `dev`, `lint`, `typecheck`, `test:e2e`, and `build`.

## What changed

- Removed the original white outer padding/border and changed the site to a full-bleed layout.
- Hid native scrollbar chrome while preserving normal scrolling and added a scroll-aware exploration cue.
- Made the sticky header opaque and rebuilt the menu as a blurred editorial overlay with correct keyboard behavior.
- Redesigned the Home hero around Johanne's name and approved portrait with matched outer gutters and responsive cropping.
- Built the scratch interaction so the grayscale portrait erases pixel by pixel into color and each social action becomes clickable only after its own area is uncovered.
- Added direct CV download and browser-view actions with an animated paper-stack presentation (paper stack later removed; see the 2026-12-08 CV row).
- Replaced the old CRT-style capstone frame with a clean editorial project preview.
- Added verified Tourly Yours client, period, role, architecture, system-scope facts, screenshots, captions, and disclosure-safe copy.
- Removed scarcity-focused phrases such as `One project. The full story.` and changed project-page messaging to focus on work, decisions, and systems.
- Added the layered slow-color preview animation and then enhanced it with a pointer-following spotlight and restrained depth.
- Updated the planning documents at each approved design checkpoint.

## Latest verification (2026-12-23)

- Lint (0 warnings), typecheck, production build and the full Playwright suite: **235 passed, 21 skipped** (device-specific), 0 failed. The portrait-ripple pixel test used to fail on slow machines (3 of 6 runs on the old build) because it looked for colour almost exactly when the ripple ends; it now looks 0.7s earlier and passed 6 of 6.
- Old build (`606bf37`) against the new one, alternating runs, headless Chrome with CPU throttling (4× desktop, 6× phone emulation for frames, 4× and a 1.6 Mbps connection for phone loading):
  - Home on a phone: fully loaded 11.3s → 3.2s, images 1641K → 189K, blocking time 1095 → 656ms. First paint is unchanged (about 1.3s), and so are the other pages' load times.
  - Home's opening animation on desktop: worst frame 1130 → 257ms, frames over 25ms 3% → 0.9%.
  - Opening Home from another page: a 1.14s freeze mid-transition → none (longest task under 0.2s).
  - Case study scrolled on a phone: typical frame 6.6 → 3.3ms, restyling 569 → 193ms.
  - Desktop scrolling: Home slightly better (p99 77 → 53ms); About, the case study and /projects about level.
- Emulation is not a real phone; the real-iPhone check of the CV pour is still open.

## Earlier verification (2026-12-13)

- Lint, typecheck, the full Playwright suite and a production build (built in a scratch worktree, so the user's `next dev` on :3000 kept running).
- Frame times: production builds of old `main` and the new code, measured in a real Chrome window with CPU throttling (4× desktop, 6× Pixel 7 emulation), alternating runs. Final share of frames over 25ms (old → new):
  - Desktop scroll: Home 11.3% → 6.1%, About 9.1% → 3.0% (with the rougher per-word edges).
  - Phone scroll (emulated): Home 2.7% → 2.0%, About about level (1.4–1.5%). Earlier rounds showed larger gains (About 5.6% → 2.1%).
  - CV pour: desktop 0.7% → 0.1% (p95 6.7 → 3.4ms), phone 0.3% → 0.1%.
  - Portrait ripple (now WebGL water): desktop 0.2% → 0.1%, phone 0.3% → 0.1%. A first version uploaded the colour mask from a canvas every frame and set up WebGL on the tap: 33% jank on the phone. Uploading from memory and setting up in idle time fixed it.
  - Hero blob: no janky frames.
- Runs are noisy (±3 points), and emulation is not a real phone. The user should still check the CV pour and the hero on their own phone: `npm run dev -- -H 0.0.0.0`, then open the LAN address.

## Earlier verification (2026-12-12)

- Before commit `5830feb`: lint, typecheck, full Playwright suite (**198 passed, 18 skipped**, device-specific) and `npm run build` all passed. A secret scan of the diff found nothing.

### Earlier (2026-12-07)

- Lint and typecheck pass, and `npm run build` passes (12 static pages).
- Full Playwright suite after the line-by-line reveal: **105 passed, 11 skipped** (device-specific), 0 failed, in two consecutive runs. The portrait-ripple pixel test is occasionally flaky, with or without the line reveal.
- Dev server: `npm run dev` on http://localhost:3000. Before `npm run build`, stop it and any orphaned `node` process running `next dev`/`start-server`, otherwise Next reports "Another next dev server is already running".
- The user tests on an iPhone through a trycloudflare tunnel to :3000. A real-iPhone check of the CV pour smoothness is still pending.

## What failed + why

There are no known current build, lint, or TypeScript failures.

Resolved issues:

- The first reduced-motion regression check failed after the two image layers were added because the new class selector was more specific than the older generic reduced-motion selector. The reduced-motion rule was updated to target `.project-preview-image` directly.
- The first pointer-depth implementation was being overridden by the existing scroll-reveal selector after the preview entered the viewport. The settled preview now has a more specific transition/transform rule so scroll entry and hover depth can coexist.
- A development-server start attempt found another Next.js server already using port 3000. Next.js briefly selected port 3001 and then exited because the existing workspace server was already available. This was not a source-code failure.

Expected incomplete items:

- Helvetica Neue embedding rights have not been supplied; the site uses Archivo Black and Inter.
- A real-iPhone check of the CV pour smoothness is still pending.
- Tourly Yours has no public demo, and its client-owned source repository must remain private.

## Next step

1. Ask the user which hobbies to include in an "Outside of code" section on About (open since 2026-12-06).
2. Formspree domain restriction is not available on the free plan; spam protection is Formshield plus the honeypot. Nothing further to do unless the plan changes.
3. Commits follow conventional-commit messages (`feat:`, `fix:`, `chore:`, `docs:`), carry no Claude co-author line, and are pushed to `main` only when the user asks. Leave the user's `next dev` on :3000 running.

Suggested opening instruction for the next conversation:

> Read `HANDOFF.md`, inspect the current files, and continue from the Next step. Preserve all confirmed portfolio facts and public-disclosure decisions.

### Phone tab overview (2026-12-15)

- `BrowserWindow` owns it: `overview` and `closed` state, `tabThumbs` and `closableTabs` props (the gallery passes its shots and `closableTabs`; the film passes neither). Closed tabs are hidden from the strip and skipped by back/forward; an effect skips a closed tab reached any other way (swipe, arrow keys). Dialog close and Reload reset `closed`.
- Zoom: FLIP between the page rect (`.bw-page`) and the card's `.bw-card-thumb`, WAAPI only. Test: "phone viewer: the tab count opens a tab overview…" (mobile project).

### Header redesign (2026-12-15)

- `SiteHeader.tsx`: `.header-marker` (page name) and `.header-actions` (ThemeToggle, `.menu-toggle`); the `.header-home` link and `handleHomeClick` are gone. Archivo loads in `layout.tsx` as `--font-header`.
- `globals.css`: `--header-h` (44px) replaces every old 62px header offset (menu overlay inset, `100svh - header` heroes, scroll margins); `--header-bg` / `--header-ink` / `--header-edge` per theme (black bar in dark, #e7e8e4 in light).
