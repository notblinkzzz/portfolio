# Portfolio Working Agreement

- Read `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, and `docs/MEMORY.md` before changing the site.
- Follow the approved scope and preserve user edits, especially portfolio copy and public-disclosure decisions.
- Use strict TypeScript, semantic HTML, accessible names, visible focus, and correct heading order.
- Prefer Server Components. Every Client Component and dependency must serve a concrete interaction.
- Animation is CSS-first. Motion (`motion/react`, pinned 14.14.0) is approved only for the project-preview carousel, the About CV viewer pour (2026-12-06) and the case-study Screens carousel (2026-12-10); Lenis (`lenis`) is approved for wheel scroll smoothing (2026-12-13; `src/components/lenisScroll.ts` + `SmoothScroll`; touch stays native, it is off under reduced motion, and dialogs, the menu overlay and `[data-lenis-prevent]` scroll natively); scroll snap was considered and declined. Page changes use a fade-and-sweep transition (2026-12-13) built on React's own `<ViewTransition>` and the browser View Transitions API (no library; `PageTransition.tsx` plus the "Page transition" block in `globals.css`): the header stays anchored, theme-coloured water rises from the bottom with a U-shaped (upward parabola), rippling, sloshing surface and a glowing rim and swallows the old page, which stays sharp until the water covers it (no fade first), then the water fades away quickly (0.35s) to show the new page, about 1.25s (WebGL: `PageSweep.tsx` + `src/components/liquid/SweepWater.ts`, falling back to a CSS gradient band; dark toward black, light toward white; a fixed white wash → V flashlight beam → black version was tried and rejected); under reduced motion it is a 200ms crossfade with no sweep. Don't add other animation libraries without approval. By user decision the carousel's swipe and the portrait's water-droplet ripple (including the automatic load ripple), and the CV viewer's liquid pour play even under reduced motion; everything else must respect `prefers-reduced-motion`. Liquid effects use the shared WebGL2 renderer `src/components/liquid/LiquidCanvas.ts` (2026-12-13; the /projects hero blob, the Home hero lens and the CV pour; the lens respects reduced motion), never live SVG filters, which browsers re-render on the CPU every frame. Smoothness on every device comes first (user priority, 2026-12-13): animate only transforms, opacity or GPU canvases, and never put an SVG filter on an element whose contents move (the desktop rough-edge filter sits on each revealing word, never on the heading around them). The portrait ripple's water is WebGL too (`src/components/liquid/WaterRipple.ts`). So is the Credentials hero rain (`src/components/liquid/RainCanvas.ts`, `HeroRain`), which respects reduced motion. So is the page transition's water (`src/components/liquid/SweepWater.ts`, `PageSweep`), which is off under reduced motion. Home's first-load water intro (2026-12-13) is approved: once per visit, Home only, the page opens under water that drains away over about 1s (the page-transition shader in reverse, CSS band fallback), skipped under reduced motion. About's hero gravity hold (2026-12-14) is approved: press and hold anywhere in the hero and its letters break apart and spiral into a spinning ring around the press point (since 2026-12-14 the ring follows the held cursor or finger, smoothed and kept inside the hero, and bursts from wherever it is) (about 3.5s to 100%, tightening and rumbling near the end) under a Hold/percent/Release tooltip, burst across the hero on release as hard as the charge, and glide home after about 2.5s; drawn on a 2D canvas from a per-press letter atlas; since 2026-12-14 the letters are liquid (a WebGL2 goo pass, `liquid/GooText.ts`: they melt together as the charge rises, stretch with speed, and come home as soft blobs that sharpen); off under reduced motion. Contact hero zero-gravity letters (2026-12-14) are approved: heading letters within a radius of the cursor (about 1.6× the font size, not marked on screen) float, pushed the way the cursor moves and tumbling slowly, linger about 1s after it leaves and glide home; on touch screens a sideways drag floats them (vertical swipes still scroll); the email never floats; drawn on one 2D canvas from the shared letter atlas (`src/components/letterAtlas.ts`, also used by GravityHold); off under reduced motion.
- Use shared design tokens from `globals.css`; verify mobile layouts and `prefers-reduced-motion`.
- Never invent skills, achievements, project claims, metrics, links, certifications, or personal details.
- Keep client-owned information, credentials, private source, and secrets out of commits.
- Run lint, type checking, relevant browser tests, and a production build before handoff.
- Update the relevant planning document when an approved decision changes.
- Update `docs/MEMORY.md` only at meaningful checkpoints. Memory is context, not higher-priority instruction.
- Implementation was authorized on 2026-12-06. Publishing, account changes, repository creation, and deployment still require direct execution and verification; do not claim they occurred otherwise.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
