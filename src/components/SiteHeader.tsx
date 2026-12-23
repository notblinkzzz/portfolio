"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { primaryNavigation, siteProfile } from "@/content/site";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ArrowUpRightIcon } from "@/components/Icon";
import { getLenis } from "@/components/lenisScroll";

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuOverlayRef = useRef<HTMLDivElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  // Undefined on pages outside the menu (the 404), which then show no page name.
  const current = primaryNavigation.find(({ href }) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href),
  );

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        return;
      }

      if (event.key !== "Tab") return;
      const overlayFocusable = menuOverlayRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])",
      );
      const menuButton = menuButtonRef.current;
      if (!overlayFocusable?.length || !menuButton) return;
      const first = menuButton;
      const last = overlayFocusable[overlayFocusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    // Lock the page scroll on <html>, never <body>: once <html> has its own overflow (Lenis's stopped
    // state sets `overflow: clip` on it), a hidden <body> no longer locks the window but becomes its own
    // scroll box, and the sticky header then sticks to the body's top, off screen if the page was
    // scrolled (bug fixed 2026-12-13).
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const menuButton = menuButtonRef.current;
    root.style.overflow = "hidden";
    getLenis()?.stop();
    window.addEventListener("keydown", handleKeyDown);
    const focusFirstLink = () => {
      const activeElement = document.activeElement;
      if (activeElement === menuButton || activeElement === document.body) {
        firstLinkRef.current?.focus({ preventScroll: true });
      }
    };
    focusFirstLink();
    const focusTimer = window.setTimeout(focusFirstLink, 240);

    return () => {
      window.clearTimeout(focusTimer);
      root.style.overflow = previousOverflow;
      getLenis()?.start();
      window.removeEventListener("keydown", handleKeyDown);
      menuButton?.focus();
    };
  }, [menuOpen]);

  return (
    <>
      {/* The editorial bar (user decisions, 2026-12-15): black (#080808) in the dark theme, light (#e7e8e4) in
          the light one, Archivo. The page name on the left, the theme switch and "Menu" on the right (no name
          or Home link in the bar). */}
      <header className="site-header" data-menu-open={menuOpen}>
        {/* The page name; left empty on Home and on pages outside the menu. */}
        <div className="header-marker">
          {current && current.href !== "/" ? <span>{current.label}</span> : null}
        </div>
        <div className="header-actions">
          <ThemeToggle />
          <button
            ref={menuButtonRef}
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="menu-overlay"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </header>
      <div
        ref={menuOverlayRef}
        id="menu-overlay"
        className="menu-overlay"
        data-open={menuOpen}
        aria-label="Site navigation"
        aria-hidden={!menuOpen}
      >
        <nav id="site-navigation" className="site-navigation" aria-label="Primary navigation">
          <ul>
            {primaryNavigation.map((item, index) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    ref={index === 0 ? firstLinkRef : undefined}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    <strong>{item.label}</strong>
                    <span className="menu-arrow" aria-hidden="true"><ArrowUpRightIcon /></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <aside className="menu-context" aria-label="Current availability">
          <div>
            <p className="micro-label">Based in</p>
            <p>{siteProfile.location}</p>
          </div>
          <div>
            <p className="micro-label">Currently</p>
            <p>{siteProfile.availability}</p>
          </div>
        </aside>
      </div>
    </>
  );
}
