"use client";

import { useEffect } from "react";
import { getLenis, startSmoothScroll, stopSmoothScroll } from "./lenisScroll";

/**
 * Turns on wheel smoothing for the page, and off again under prefers-reduced-motion.
 * While a viewer dialog is open (they all set data-dialog-open on <html>), the page behind is paused.
 */
export function SmoothScroll() {
  useEffect(() => {
    const html = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncDialog = () => {
      const lenis = getLenis();
      if (!lenis) return;
      if (html.hasAttribute("data-dialog-open")) lenis.stop();
      else lenis.start();
    };
    const sync = () => {
      if (reduced.matches) stopSmoothScroll();
      else startSmoothScroll();
      syncDialog();
    };
    sync();
    reduced.addEventListener("change", sync);
    const observer = new MutationObserver(syncDialog);
    observer.observe(html, { attributes: true, attributeFilter: ["data-dialog-open"] });
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      stopSmoothScroll();
    };
  }, []);

  return null;
}
