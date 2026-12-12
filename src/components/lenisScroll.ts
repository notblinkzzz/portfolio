import Lenis from "lenis";

/**
 * Wheel smoothing for the window (approved 2026-12-13). Lenis drives the native window scroll,
 * so scroll listeners, sticky elements and observers keep working. Touch stays native (phones
 * already glide), and it never starts under reduced motion. Nested scrollers — native dialogs,
 * the menu overlay and anything marked data-lenis-prevent — scroll natively.
 */
let lenis: Lenis | null = null;

export function startSmoothScroll(): Lenis {
  lenis ??= new Lenis({
    lerp: 0.1,
    wheelMultiplier: 1,
    autoRaf: true,
    anchors: true,
    stopInertiaOnNavigate: true,
    allowNestedScroll: true,
    prevent: (node) => Boolean(node.closest("dialog, .menu-overlay, [data-lenis-prevent]")),
  });
  return lenis;
}

export function stopSmoothScroll() {
  lenis?.destroy();
  lenis = null;
}

export function getLenis(): Lenis | null {
  return lenis;
}

/** Jump the window instantly, without an in-flight glide overwriting it. */
export function scrollWindowInstantly(top: number) {
  if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
  else window.scrollTo(0, top);
}
