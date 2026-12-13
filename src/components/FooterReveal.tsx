"use client";

import { useEffect, useRef } from "react";

/**
 * Turns on the footer's curtain reveal (CSS: `.site-footer[data-reveal="on"]` sticks to the bottom
 * of the screen under the page) only while the whole footer fits on screen; a taller footer would
 * keep its own top hidden. Runs only when sizes change, never while scrolling.
 */
export function FooterReveal() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const footer = ref.current?.closest<HTMLElement>(".site-footer");
    if (!footer) return;
    const update = () => {
      footer.dataset.reveal = footer.offsetHeight <= window.innerHeight ? "on" : "off";
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(footer);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      delete footer.dataset.reveal;
    };
  }, []);

  return <span ref={ref} hidden />;
}
