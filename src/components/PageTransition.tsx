"use client";

import { usePathname } from "next/navigation";
import { ViewTransition } from "react";
import { playPageSweep } from "@/components/PageSweep";

/**
 * Fade-and-sweep page transition (approved 2026-12-13; watery since the same day: PageSweep). Keyed by pathname so every route change,
 * nested ones like /projects → /projects/[slug] included, runs the old page's exit and the new
 * page's enter. The animation itself is CSS in globals.css (`.page-out`, `.page-in`, the
 * `page-sweep` band and the anchored header). Only <Link>/router navigations animate; browser
 * Back/Forward and same-page hash links change instantly.
 */
export function PageTransition({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();

  return (
    <ViewTransition key={pathname} enter="page-in" exit="page-out" default="none" onEnter={() => playPageSweep()}>
      {children}
    </ViewTransition>
  );
}
