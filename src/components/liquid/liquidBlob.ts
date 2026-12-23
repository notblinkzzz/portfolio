import type { LiquidCanvas } from "@/components/liquid/LiquidCanvas";

/** Tail drops that trail the lead blob, and wobble drops that keep its outline moving. */
const TAIL = [0.8, 0.68, 0.58, 0.5, 0.42, 0.35];
const WOBBLE = 4;
const BALLS = 1 + TAIL.length + WOBBLE;
/** Lead spring (per second): a little under critical damping, so it overshoots like thick paint. */
const SPRING = 90;
const DAMPING = 15;
/** How long the measured rest box is trusted before it is measured again. */
const BOX_TTL_MS = 250;
/** A tap on phones pulls the blob there for this long before it drifts again. */
const TAP_HOLD_MS = 2600;

export interface BlobBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LiquidBlobOptions {
  /** The element the canvas fills (positions are relative to it). */
  host: HTMLElement;
  /** The section that receives the pointer and decides visibility. */
  hero: HTMLElement;
  liquid: LiquidCanvas;
  /** The blob's radius (px) for the host's size. */
  radius: (width: number, height: number) => number;
  /** Where the blob rests on desktop and drifts on touch, in host coordinates. */
  restBox: () => BlobBox;
  /** "drop": falls from above into the rest box; "grow": swells up where it first appears. */
  entrance: "drop" | "grow";
  /** On desktop with no pointer over the hero: "rest" over the rest box, or "hide" (shrink away). */
  idle: "rest" | "hide";
  /** Called after the host changes size (e.g. to rebuild a texture). */
  onResize?: () => void;
  /**
   * "pointer" (default): the mouse leads it and a tap pulls it on touch. "drift": it ignores the pointer
   * and wanders slowly over the rest box on its own, on every device.
   */
  follow?: "pointer" | "drift";
}



/**
 * The liquid blob shared by the Projects title and the Home lens: a spring-led lead drop with a trail of
 * smaller drops that merge and split, and lobes that swell in turn so it never reads as a circle. The
 * mouse or pen leads it; on touch it drifts over the rest box and a tap pulls it to the finger. It runs
 * only while the hero is on screen and the tab is visible, and sleeps once it has shrunk away.
 */
export function startLiquidBlob(options: LiquidBlobOptions) {
  const { host, hero, liquid, radius: radiusFor, restBox, entrance, idle } = options;
  const drift = options.follow === "drift";
  /** When the drift's clock started (the blob's first appearance). */
  let driftOrigin = 0;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  let width = 1;
  let height = 1;
  let radius = 100;
  const balls = new Float32Array(BALLS * 3);
  const lead = { x: 0, y: 0, vx: 0, vy: 0 };
  const tail = TAIL.map(() => ({ x: 0, y: 0 }));
  let presence = 0;
  let live = false;
  let pointer: { x: number; y: number } | null = null;
  let tap: { x: number; y: number; until: number } | null = null;
  let frame = 0;
  let lastTime = 0;
  let visible = false;
  let box: BlobBox = { x: 0, y: 0, width: 1, height: 1 };
  let boxTime = -Infinity;
  const disposers: (() => void)[] = [];

  /** The rest box, measured a few times a second: measuring the page on every frame forced an extra layout. */
  function rest(time: number) {
    if (time - boxTime > BOX_TTL_MS) {
      box = restBox();
      boxTime = time;
    }
    return box;
  }

  function resize() {
    const rect = host.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    radius = radiusFor(width, height);
    liquid.setSize(width, height);
    boxTime = -Infinity;
    options.onResize?.();
  }
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  disposers.push(() => resizeObserver.disconnect());

  function place(x: number, y: number) {
    lead.x = x;
    lead.y = y;
    lead.vx = 0;
    lead.vy = 0;
    tail.forEach((drop) => {
      drop.x = x;
      drop.y = y;
    });
  }

  /** Whether the blob should be showing now. */
  function wanted() {
    return drift || idle === "rest" || !fine.matches || pointer !== null;
  }

  function target(time: number) {
    const box = rest(time);
    if (drift) {
      // A slow Lissajous wander across the whole box; the offset rates keep the path from visibly repeating.
      // Its clock starts when the blob appears, at the box's top-left corner (sin(-π/2) = -1).
      const t = (time - driftOrigin) / 1000;
      return {
        x: box.x + box.width * (0.5 + 0.45 * Math.sin(t * 0.21 - Math.PI / 2)),
        y: box.y + box.height * (0.5 + 0.45 * Math.sin(t * 0.29 - Math.PI / 2)),
      };
    }
    if (pointer) return pointer;
    if (tap && time < tap.until) return tap;
    if (fine.matches) return { x: box.x + box.width * 0.42, y: box.y + box.height * 0.42 };
    // Phones and tablets: a slow loop over the rest box.
    const t = time / 1000;
    return {
      x: box.x + box.width * (0.45 + 0.32 * Math.sin(t * 0.27)),
      y: box.y + box.height * (0.45 + 0.3 * Math.sin(t * 0.37 + 1.2)),
    };
  }

  function step(time: number) {
    const dt = Math.min(1 / 30, lastTime ? (time - lastTime) / 1000 : 1 / 60);
    lastTime = time;
    const goal = target(time);
    lead.vx += (SPRING * (goal.x - lead.x) - DAMPING * lead.vx) * dt;
    lead.vy += (SPRING * (goal.y - lead.y) - DAMPING * lead.vy) * dt;
    lead.x += lead.vx * dt;
    lead.y += lead.vy * dt;
    let previous = lead as { x: number; y: number };
    tail.forEach((drop, index) => {
      const follow = 1 - Math.exp(-dt * (17 - index * 1.8));
      drop.x += (previous.x - drop.x) * follow;
      drop.y += (previous.y - drop.y) * follow;
      previous = drop;
    });
    const want = wanted() ? 1 : 0;
    presence += (want - presence) * (1 - Math.exp(-dt * (want ? 4 : 6)));

    const r = radius * presence;
    let i = 0;
    const put = (x: number, y: number, size: number) => {
      balls[i * 3] = x;
      balls[i * 3 + 1] = y;
      balls[i * 3 + 2] = size;
      i += 1;
    };
    put(lead.x, lead.y, r);
    tail.forEach((drop, index) => put(drop.x, drop.y, r * TAIL[index]));
    // Wobble drops orbit at the edge at different speeds and swell in turn, pushing lobes out of
    // the outline so it never sits still or reads as a circle.
    for (let w = 0; w < WOBBLE; w += 1) {
      const angle = time * 0.0009 * (1 + w * 0.45) * (w % 2 ? -1 : 1) + w * 1.7;
      const distance = r * (0.62 + 0.14 * Math.sin(time * 0.0013 + w * 1.9));
      const size = r * (0.46 + 0.1 * Math.sin(time * 0.0021 + w * 2.4));
      put(lead.x + Math.cos(angle) * distance, lead.y + Math.sin(angle) * distance, size);
    }
    liquid.draw(balls, i, time);
    // Fully shrunk away and not wanted: clear and sleep until the pointer comes back.
    return want === 0 && presence < 0.01;
  }

  function loop(time: number) {
    frame = 0;
    if (liquid.isLost) return stop();
    if (step(time)) {
      presence = 0;
      liquid.clear();
      return;
    }
    frame = window.requestAnimationFrame(loop);
  }

  function run() {
    if (frame || !live || !visible || document.hidden) return;
    if (idle === "hide" && !wanted() && presence < 0.01) return;
    lastTime = 0;
    liquid.resetClock();
    frame = window.requestAnimationFrame(loop);
  }

  function stop() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  }

  // Runs only while the hero is on screen and the tab is visible.
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) run();
    else stop();
  });
  viewObserver.observe(hero);
  const onVisibility = () => (document.hidden ? stop() : run());
  document.addEventListener("visibilitychange", onVisibility);
  disposers.push(() => viewObserver.disconnect(), () => document.removeEventListener("visibilitychange", onVisibility));

  // ── Pointer: the mouse leads the blob; on touch a tap pulls it there ──
  function local(event: PointerEvent) {
    const rect = host.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const point = local(event);
    // A blob that had shrunk away grows back where the pointer is, rather than flying over from where it left.
    if (entrance === "grow" && presence < 0.05) place(point.x, point.y);
    pointer = point;
    run();
  };
  const onLeave = () => {
    pointer = null;
  };
  const onDown = (event: PointerEvent) => {
    if (event.pointerType === "touch") tap = { ...local(event), until: performance.now() + TAP_HOLD_MS };
  };
  if (!drift) {
    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave);
    hero.addEventListener("pointerdown", onDown, { passive: true });
    disposers.push(() => {
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
      hero.removeEventListener("pointerdown", onDown);
    });
  }

  return {
    /** Starts the blob (call once its texture is ready). */
    begin() {
      if (live) return;
      boxTime = -Infinity;
      const box = rest(performance.now());
      if (entrance === "drop") {
        const x = box.x + box.width * 0.42;
        place(x, -radius * 2.5);
        lead.vy = 900;
      } else if (drift) {
        // Grow where the wander starts (the box's top-left: the start of the name), then set off from there.
        driftOrigin = performance.now();
        const start = target(driftOrigin);
        place(start.x, start.y);
      } else {
        place(box.x + box.width * 0.45, box.y + box.height * 0.45);
      }
      live = true;
      host.dataset.ready = "true";
      run();
    },
    destroy() {
      stop();
      disposers.forEach((dispose) => dispose());
      delete host.dataset.ready;
    },
  };
}
