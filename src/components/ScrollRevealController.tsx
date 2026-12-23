"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { readCssMs } from "@/components/cssTime";
import { introActive, whenIntroClears } from "@/components/introState";
import { createLineReveal } from "@/components/lineReveal";

/**
 * Scroll reveals that replay: an element reveals as it enters the lower part of the
 * viewport and resets once it is completely off screen, so it animates again on return.
 * Elements that left through the top come back from above with their stagger reversed.
 * Reduced motion uses the same timing with opacity-only fades (see globals.css).
 *
 * After a page change with the transition (PageTransition/PageSweep), the new page's reveals are held
 * hidden until the water has covered the screen (--page-rise-duration), then play as the water clears:
 * the new page mounts while the transition is still running, so without the hold its first screen would
 * either reveal unseen under the water or skip the reveal (the non-animated setup phase) altogether.
 */
export function ScrollRevealController() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (!("IntersectionObserver" in window)) {
      root.removeAttribute("data-reveal-ready");
      return;
    }

    const applyMotionMode = () => {
      if (reducedQuery.matches) root.setAttribute("data-reveal-motion", "reduced");
      else root.removeAttribute("data-reveal-motion");
    };
    applyMotionMode();
    reducedQuery.addEventListener("change", applyMotionMode);

    root.setAttribute("data-reveal-ready", "setup");
    // A page change under the transition's water: hold every reveal until the water covers the screen.
    // (`activeViewTransition` is newer than TypeScript's DOM types.)
    const activeTransition = (document as Document & { activeViewTransition?: ViewTransition | null }).activeViewTransition ?? null;
    const pageTransition = Boolean(activeTransition);
    // The Home intro's water covers the page on the first load of a visit: hold the same way.
    const intro = introActive();
    let held = (pageTransition && !reducedQuery.matches) || intro;
    const registered = new WeakSet<Element>();
    // When each element was last revealed. Exit reports measured before its entrance
    // transition settled describe the hidden (offset) box, not its real position.
    const revealedAt = new WeakMap<Element, number>();
    const SETTLE_MS = 700;
    const pendingChecks = new Set<number>();
    // data-settled marks a reveal whose animation has finished. On touch devices the CSS only
    // applies the (expensive) text-grain filter to settled elements, keeping motion smooth.
    const settleTimers = new WeakMap<Element, number>();
    // Elements revealed together share one style read for their delays, once all of them are marked.
    const settling = new Set<Element>();
    const queueSettle = (element: Element) => {
      if (!settling.size) {
        queueMicrotask(() => {
          const batch = [...settling];
          settling.clear();
          batch.forEach(scheduleSettle);
        });
      }
      settling.add(element);
    };
    const scheduleSettle = (element: Element) => {
      const previous = settleTimers.get(element);
      if (previous !== undefined) window.clearTimeout(previous);
      const delay = parseFloat(getComputedStyle(element).getPropertyValue("--reveal-delay")) || 0;
      const wait = delay + 700;
      const timer = window.setTimeout(() => {
        settleTimers.delete(element);
        pendingChecks.delete(timer);
        if (element.getAttribute("data-revealed") === "true") element.setAttribute("data-settled", "true");
      }, wait);
      settleTimers.set(element, timer);
      pendingChecks.add(timer);
    };
    // Remember which edge an element left through, so it re-enters from that side
    // (and its staggered parts play in reverse when coming back from above).
    const hide = (element: Element, bounds: DOMRectReadOnly) => {
      element.setAttribute("data-reveal-from", bounds.bottom <= 0 ? "above" : "below");
      element.removeAttribute("data-revealed");
      element.removeAttribute("data-settled");
      const timer = settleTimers.get(element);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        settleTimers.delete(element);
      }
    };
    const reveal = (element: Element) => {
      if (held) return;
      if (element.getAttribute("data-revealed") === "true") {
        // Already revealed (e.g. by a previous mount of this effect): make sure it still settles.
        if (element.getAttribute("data-settled") !== "true" && !settleTimers.has(element)) queueSettle(element);
        return;
      }
      element.setAttribute("data-revealed", "true");
      revealedAt.set(element, performance.now());
      queueSettle(element);
    };
    /** Reveals those already past the enter line. All are measured before any is revealed (one layout, not one each). */
    const revealInView = (elements: Iterable<Element>) => {
      const enter = window.innerHeight * 0.88;
      Array.from(elements)
        .filter((element) => {
          const bounds = element.getBoundingClientRect();
          return bounds.top < enter && bounds.bottom > 0;
        })
        .forEach(reveal);
    };

    // Reveal when the element crosses into the lower ~12% of the viewport.
    const enterObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) reveal(entry.target);
        });
      },
      { threshold: 0, rootMargin: "0px 0px -12% 0px" },
    );

    // Reset only once the element is completely outside the viewport.
    const exitObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) return;
          const target = entry.target;
          const since = revealedAt.get(target);
          if (since === undefined || entry.time >= since + SETTLE_MS) {
            hide(target, entry.boundingClientRect);
            return;
          }
          // The report may describe the hidden, offset box. Re-check the settled position.
          const wait = since + SETTLE_MS - performance.now();
          const timer = window.setTimeout(() => {
            pendingChecks.delete(timer);
            const bounds = target.getBoundingClientRect();
            if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) hide(target, bounds);
          }, Math.max(0, wait));
          pendingChecks.add(timer);
        });
      },
      { threshold: 0, rootMargin: "0px" },
    );

    const registerWithin = (scope: ParentNode) => {
      const found = [...scope.querySelectorAll<HTMLElement>("[data-reveal]")];
      if (scope instanceof HTMLElement && scope.matches("[data-reveal]")) found.unshift(scope);
      const fresh = found.filter((element) => !registered.has(element));
      if (!fresh.length) return;
      revealInView(fresh);
      fresh.forEach((element) => {
        registered.add(element);
        enterObserver.observe(element);
        exitObserver.observe(element);
      });
    };

    const mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) {
            registerWithin(node);
            if (!node.classList.contains("reveal-lw")) scheduleScan(node);
          }
        });
      });
    });

    // Body text reveals line by line (see lineReveal.ts).
    const lines = createLineReveal();
    lines.hold(held);
    const pendingScans = new Set<ParentNode>();
    let scanFrame = 0;
    const scheduleScan = (scope: ParentNode) => {
      pendingScans.add(scope);
      if (scanFrame) return;
      scanFrame = window.requestAnimationFrame(() => {
        scanFrame = 0;
        const scopes = Array.from(pendingScans);
        pendingScans.clear();
        scopes.forEach((pending) => {
          if (!(pending instanceof Node) || pending.isConnected) lines.scan(pending);
        });
      });
    };

    mutationObserver.observe(document.body, { childList: true, subtree: true });
    registerWithin(document);
    lines.scan(document);

    // Elements near the end of the page can never rise past the enter line, so reveal
    // everything not above the viewport once the bottom is reached. (Hidden elements are
    // offset downward by their entrance transform, so their box can sit below the screen.)
    const revealRemainingAtPageEnd = () => {
      if (held) return;
      const atEnd =
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
      lines.update({ pageEnd: atEnd });
      if (!atEnd) return;
      Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed="true"])'))
        .filter((element) => element.getBoundingClientRect().bottom > 0)
        .forEach(reveal);
    };

    let scrollFrame = 0;
    const handleScroll = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        revealRemainingAtPageEnd();
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });

    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        root.setAttribute("data-reveal-ready", "true");
        revealRemainingAtPageEnd();
      });
    });

    // Under the water: let the reveals go once it covers the screen, so they play as it clears.
    let releaseTimer = 0;
    const release = () => {
      if (!held) return;
      held = false;
      lines.hold(false);
      root.setAttribute("data-reveal-ready", "true");
      revealInView(document.querySelectorAll("[data-reveal]"));
      lines.update();
      revealRemainingAtPageEnd();
    };
    let stopIntroWait = () => {};
    if (intro) stopIntroWait = whenIntroClears(release);
    else if (held) {
      const rise = readCssMs(getComputedStyle(root), "--page-rise-duration", 900);
      releaseTimer = window.setTimeout(release, rise);
      // In case the transition ends (or is skipped) first.
      void activeTransition?.finished.finally(release);
    }

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.clearTimeout(releaseTimer);
      stopIntroWait();
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
      if (scanFrame) window.cancelAnimationFrame(scanFrame);
      lines.destroy();
      pendingChecks.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      reducedQuery.removeEventListener("change", applyMotionMode);
      enterObserver.disconnect();
      exitObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [pathname]);

  return null;
}
