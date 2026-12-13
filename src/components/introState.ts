/**
 * The Home intro (IntroWater, 2026-12-13): on the first load of a visit the page opens under water,
 * which drains away to uncover the hero. The inline script in layout.tsx sets data-intro="play" on
 * <html> before the first paint; IntroWater moves it to "draining", then "clearing" once the surface
 * has dropped far enough to show the hero's top, and removes it when done.
 *
 * Anything that would otherwise play unseen under the water (the hero's reveals, the portrait's load
 * ripple) waits with whenIntroClears().
 */
export function introActive() {
  const state = document.documentElement.getAttribute("data-intro");
  return state === "play" || state === "draining";
}

/** Calls back now if no intro is covering the page, otherwise as soon as it starts clearing. */
export function whenIntroClears(callback: () => void): () => void {
  if (!introActive()) {
    callback();
    return () => {};
  }
  const observer = new MutationObserver(() => {
    if (introActive()) return;
    observer.disconnect();
    callback();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
  return () => observer.disconnect();
}
