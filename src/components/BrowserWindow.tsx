"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  ImageIcon,
  MaximizeIcon,
  MinimizeIcon,
  PlayIcon,
  ReloadIcon,
  RestoreIcon,
} from "@/components/Icon";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
/** The loading line gives up waiting after this long (a slow network still ends the sweep). */
const LOAD_TIMEOUT_MS = 4000;

interface NavAction {
  label: string;
  /** Leave out to show the button disabled. */
  onClick?: () => void;
}

/** A tab's picture in the phone tab overview. */
interface TabThumb {
  src: string;
  width: number;
  height: number;
}

interface BrowserWindowProps {
  /** One label per tab; the active one is raised. */
  tabs: string[];
  activeTab?: number;
  /** Makes the tabs clickable (the gallery's screens, the film's chapters). */
  onSelectTab?: (index: number) => void;
  /** Accessible name of a clickable tab. */
  tabLabel?: (index: number) => string;
  /** Accessible name of the clickable tab group. */
  tabsLabel?: string;
  tabIcon: "image" | "film";
  /** Pictures for the phone tab overview's cards (one per tab); without them a card shows the icon. */
  tabThumbs?: TabThumb[];
  /** Lets the overview's cards be closed (hidden until reload or the next opening). */
  closableTabs?: boolean;
  /** Put on the active tab's text, so the dialog can be named by it. */
  titleId?: string;
  /** The description shown in the address bar, written as a slug. */
  address: string;
  back?: NavAction;
  forward?: NavAction;
  reload: Required<NavAction>;
  onClose: () => void;
  /** What minimize shrinks into: the thumbnail or button that opened the viewer. */
  getOrigin: () => HTMLElement | null;
  /** Changes when the page shows something new: the loading line runs again. */
  loadKey: string;
  closeAutoFocus?: boolean;
  /**
   * Shows the current page again after the "can't be reached" page (the viewer remounts its image).
   * Without it, any film in the page just plays again.
   */
  onRefresh?: () => void;
  /** Extra props for the page area (the gallery's swipe handlers). */
  pageProps?: HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
}

/** "Public landing page, CALABARZON." -> "public-landing-page-calabarzon" */
export function toSlug(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function reducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * The media viewers' window frame (user decision, 2026-12-14): each image or film viewer (not the CV)
 * looks like a browser window.
 * - A tab strip on top (one tab per screen or chapter where there are several, clickable), with
 *   minimize, maximize and close at the right, as on a desktop window.
 * - A toolbar: back and forward (previous and next screen or chapter), reload ("start over"), and an
 *   address bar showing the description as a slug, with a loading line that sweeps while media loads.
 * - Minimize shrinks the window into whatever opened it, then closes. Maximize fills the screen (and
 *   restores). Both animate unless reduced motion is on; the viewer stays a native modal <dialog>.
 * - Phones: a phone browser instead, with the toolbar at the bottom (back, forward, address, reload,
 *   tab count, close) and no tab strip or minimize/maximize (CSS only).
 */
export function BrowserWindow({
  tabs,
  activeTab = 0,
  onSelectTab,
  tabLabel,
  tabsLabel,
  tabIcon,
  tabThumbs,
  closableTabs = false,
  titleId,
  address,
  back,
  forward,
  reload,
  onClose,
  getOrigin,
  loadKey,
  closeAutoFocus,
  onRefresh,
  pageProps,
  children,
}: BrowserWindowProps) {
  const slug = toSlug(address);
  /** What was typed and entered in the address bar: shows the browser's "can't be reached" page. */
  const [unreachable, setUnreachable] = useState<string | null>(null);
  const shown = unreachable ?? slug;
  const [draft, setDraft] = useState(shown);
  const [shownBefore, setShownBefore] = useState(shown);
  // A new screen, chapter or error rewrites the address (React's "adjust state on prop change").
  if (shown !== shownBefore) {
    setShownBefore(shown);
    setDraft(shown);
  }
  const [loadKeyBefore, setLoadKeyBefore] = useState(loadKey);
  if (loadKey !== loadKeyBefore) {
    setLoadKeyBefore(loadKey);
    setUnreachable(null);
  }
  const rootRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const loadCleanup = useRef<(() => void) | null>(null);
  const minimizing = useRef(false);
  /** The finished minimize stays applied (fill) until the viewer opens again. */
  const shrinkAnimations = useRef<Animation[]>([]);
  const [maximized, setMaximized] = useState(false);
  const Icon = tabIcon === "film" ? PlayIcon : ImageIcon;
  /**
   * The phone tab overview (user decisions, 2026-12-15): the tab-count button opens a 2-column grid of
   * cards, one per tab, the current one outlined; tapping a card shows that tab. The current page
   * shrinks into its card on the way in and the tapped card grows back into the page on the way out
   * (a fade under reduced motion). Where tabs are closable, each card's x hides that tab until reload
   * or the next opening; closing the last one closes the viewer.
   */
  const [overview, setOverview] = useState(false);
  const [closed, setClosed] = useState<number[]>([]);
  const overviewRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLButtonElement>(null);
  /** Set while the overview's entrance should zoom from the page. */
  const zoomIn = useRef(false);
  const leaving = useRef(false);
  const lastActive = useRef(activeTab);
  const isOpen = (index: number) => !closed.includes(index);
  const openTabs = tabs.map((_, index) => index).filter(isOpen);

  const dialogOf = () => rootRef.current?.closest("dialog") ?? null;

  /** Sweeps the loading line until every image and video in the page has loaded. */
  const runLoad = useCallback(() => {
    const line = lineRef.current;
    const page = pageRef.current;
    if (!line || !page) return;
    loadCleanup.current?.();
    line.dataset.state = "idle";
    void line.offsetWidth; // restart from empty
    line.dataset.state = "loading";
    const ready = () =>
      Array.from(page.querySelectorAll("img")).every((image) => image.complete && image.naturalWidth > 0) &&
      Array.from(page.querySelectorAll("video")).every((video) => video.readyState >= 2);
    let frame = 0;
    const finish = () => {
      cleanup();
      line.dataset.state = "done";
    };
    const check = () => {
      if (ready()) finish();
    };
    const timer = window.setTimeout(finish, LOAD_TIMEOUT_MS);
    const cleanup = () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      page.removeEventListener("load", check, true);
      page.removeEventListener("loadeddata", check, true);
      page.removeEventListener("error", finish, true);
      loadCleanup.current = null;
    };
    // load, loadeddata and error don't bubble, but they do pass through the capture phase.
    page.addEventListener("load", check, true);
    page.addEventListener("loadeddata", check, true);
    page.addEventListener("error", finish, true);
    loadCleanup.current = cleanup;
    // Already loaded (cached): still a short sweep, so the reload reads.
    if (ready()) frame = window.requestAnimationFrame(() => window.requestAnimationFrame(finish));
  }, []);

  // Opening runs the loading line; closing restores the window (and drops a finished minimize).
  useEffect(() => {
    const dialog = rootRef.current?.closest("dialog");
    if (!dialog) return;
    let wasOpen = dialog.open;
    const observer = new MutationObserver(() => {
      if (dialog.open === wasOpen) return;
      wasOpen = dialog.open;
      if (dialog.open) {
        shrinkAnimations.current.forEach((animation) => animation.cancel());
        shrinkAnimations.current = [];
        minimizing.current = false;
        runLoad();
      } else {
        loadCleanup.current?.();
        dialog.removeAttribute("data-maximized");
        setMaximized(false);
        setUnreachable(null);
        setOverview(false);
        setClosed([]);
      }
    });
    observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    return () => {
      observer.disconnect();
      loadCleanup.current?.();
    };
  }, [runLoad]);

  // New screen or chapter: load again.
  useEffect(() => {
    if (dialogOf()?.open) runLoad();
  }, [loadKey, runLoad]);

  function minimize() {
    const dialog = dialogOf();
    const origin = getOrigin();
    if (minimizing.current) return;
    const to = origin?.getBoundingClientRect();
    if (!dialog || !to || !to.width || !to.height || reducedMotion()) {
      onClose();
      return;
    }
    minimizing.current = true;
    const from = dialog.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const shrink = dialog.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${to.width / from.width}, ${to.height / from.height})`, opacity: 0.15 },
      ],
      { duration: 380, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" },
    );
    shrinkAnimations.current = [shrink];
    try {
      shrinkAnimations.current.push(
        dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, pseudoElement: "::backdrop", fill: "forwards" }),
      );
    } catch {
      // No ::backdrop animations here: the backdrop just goes with the close.
    }
    shrink.finished.then(onClose, () => undefined);
  }

  function toggleMaximize() {
    const dialog = dialogOf();
    if (!dialog) return;
    const next = !maximized;
    const first = dialog.getBoundingClientRect();
    dialog.toggleAttribute("data-maximized", next);
    setMaximized(next);
    if (reducedMotion()) return;
    const last = dialog.getBoundingClientRect();
    const dx = first.left + first.width / 2 - (last.left + last.width / 2);
    const dy = first.top + first.height / 2 - (last.top + last.height / 2);
    dialog.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${first.width / last.width}, ${first.height / last.height})` },
        { transform: "none" },
      ],
      { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }

  function handleReload() {
    if (unreachable !== null) {
      // After the error page, reload just brings the current page back (and loads its image again).
      setUnreachable(null);
      if (onRefresh) onRefresh();
      else pageRef.current?.querySelectorAll("video").forEach((video) => video.play().catch(() => undefined));
    } else {
      setClosed([]);
      reload.onClick();
    }
    runLoad();
    if (!reducedMotion()) {
      pageRef.current?.animate(
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }

  // A closed tab is skipped however it was reached (a swipe or an arrow key): on in the same
  // direction, or back the other way at the end.
  useEffect(() => {
    const from = lastActive.current;
    lastActive.current = activeTab;
    if (!onSelectTab || !closed.includes(activeTab)) return;
    const ahead = activeTab >= from ? openTabs.filter((i) => i > activeTab) : openTabs.filter((i) => i < activeTab).reverse();
    const behind = activeTab >= from ? openTabs.filter((i) => i < activeTab).reverse() : openTabs.filter((i) => i > activeTab);
    const next = ahead[0] ?? behind[0];
    if (next !== undefined) onSelectTab(next);
  }, [activeTab, closed, onSelectTab, openTabs]);

  /**
   * Lays a card's picture exactly over the page's image (or film), framed and rounded as it is there, so
   * the zoom lands on what the page shows rather than the bare page area around it.
   */
  function overPage(card: HTMLElement) {
    const page = pageRef.current;
    const media = page?.querySelector<HTMLElement>("img, video") ?? page;
    const target = media?.getBoundingClientRect();
    const thumb = card.getBoundingClientRect();
    if (!media || !target || !target.width || !thumb.width || !thumb.height) return null;
    const scaleX = target.width / thumb.width;
    const scaleY = target.height / thumb.height;
    const dx = target.left + target.width / 2 - (thumb.left + thumb.width / 2);
    const dy = target.top + target.height / 2 - (thumb.top + thumb.height / 2);
    // The corner radius is drawn before the scale, so it's divided by it to come out right on screen.
    const radius = parseFloat(getComputedStyle(media).borderTopLeftRadius) || 0;
    return {
      transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`,
      borderRadius: `${radius / scaleX}px / ${radius / scaleY}px`,
    };
  }

  function thumbOf(index: number) {
    return overviewRef.current?.querySelector<HTMLElement>(`[data-card="${index}"] .bw-card-thumb`) ?? null;
  }

  function openOverview() {
    zoomIn.current = true;
    leaving.current = false;
    setOverview(true);
  }

  // The way in: the page shrinks into the current tab's card while the grid fades up behind it.
  useLayoutEffect(() => {
    if (!overview || !zoomIn.current) return;
    zoomIn.current = false;
    const root = overviewRef.current;
    const thumb = thumbOf(activeTab);
    thumb?.scrollIntoView({ block: "center" });
    (thumb?.closest(".bw-card")?.querySelector<HTMLElement>(".bw-card-open") ?? root)?.focus({ preventScroll: true });
    if (!root) return;
    if (reducedMotion()) {
      root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
      return;
    }
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    const from = thumb ? overPage(thumb) : null;
    if (thumb && from) {
      thumb.animate([from, { transform: "none", borderRadius: getComputedStyle(thumb).borderRadius }], {
        duration: 340,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per opening
  }, [overview]);

  function closeOverview(show = activeTab) {
    const root = overviewRef.current;
    if (!root || leaving.current) return;
    leaving.current = true;
    if (show !== activeTab) onSelectTab?.(show);
    const done = () => {
      setOverview(false);
      leaving.current = false;
      countRef.current?.focus({ preventScroll: true });
    };
    if (reducedMotion()) {
      root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" }).finished.then(done, done);
      return;
    }
    const thumb = thumbOf(show);
    const to = thumb ? overPage(thumb) : null;
    // The tapped card grows back into the page; the rest of the grid fades away under it.
    root.dataset.leaving = "true";
    const backdrop = getComputedStyle(root).backgroundColor;
    root.animate([{ backgroundColor: backdrop }, { backgroundColor: "transparent" }], {
      duration: 260,
      easing: "ease-in",
      fill: "forwards",
    });
    root.querySelectorAll<HTMLElement>(".bw-card").forEach((card) => {
      if (card.dataset.card !== String(show)) card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
    });
    root.querySelector(`[data-card="${show}"] .bw-card-head`)?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
    if (thumb && to) {
      thumb.animate([{ transform: "none", borderRadius: getComputedStyle(thumb).borderRadius }, to], {
        duration: 320,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      }).finished.then(done, done);
    } else {
      done();
    }
  }

  function closeTab(index: number) {
    if (openTabs.length <= 1) {
      setOverview(false);
      onClose();
      return;
    }
    const finish = () => {
      setClosed((list) => [...list, index]);
      if (index === activeTab) {
        // As in a browser: the next tab along takes over, or the one before at the end.
        const next = openTabs.find((i) => i > index) ?? [...openTabs].reverse().find((i) => i < index);
        if (next !== undefined) onSelectTab?.(next);
      }
      // Keep focus in the grid (selecting a screen can hand it to the viewer), on the next card along.
      const along = openTabs.find((i) => i > index) ?? [...openTabs].reverse().find((i) => i < index);
      window.requestAnimationFrame(() =>
        overviewRef.current?.querySelector<HTMLElement>(`[data-card="${along}"] .bw-card-open`)?.focus({ preventScroll: true }),
      );
    };
    const card = overviewRef.current?.querySelector<HTMLElement>(`[data-card="${index}"]`);
    if (!card || reducedMotion()) {
      finish();
      return;
    }
    card
      .animate(
        [
          { transform: "none", opacity: 1 },
          { transform: "translateX(-40%) scale(0.9)", opacity: 0 },
        ],
        { duration: 200, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" },
      )
      .finished.then(finish, finish);
  }

  function handleOverviewKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // The overview's keys stay in it: Escape leaves it (not the viewer), and the arrows don't move screens.
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeOverview();
    } else if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.stopPropagation();
    }
  }

  // With tabs closed, back and forward skip them.
  const prevOpen = [...openTabs].reverse().find((i) => i < activeTab);
  const nextOpen = openTabs.find((i) => i > activeTab);
  const backAction: NavAction | undefined =
    closed.length && onSelectTab
      ? { label: back?.label ?? "Back", onClick: prevOpen !== undefined ? () => onSelectTab(prevOpen) : undefined }
      : back;
  const forwardAction: NavAction | undefined =
    closed.length && onSelectTab
      ? { label: forward?.label ?? "Forward", onClick: nextOpen !== undefined ? () => onSelectTab(nextOpen) : undefined }
      : forward;

  const many = tabs.length > 1;

  return (
    <div ref={rootRef} className="cert-dialog-panel bw" data-line-reveal="off">
      <div className="bw-chrome">
        <div className="bw-tabs" role={onSelectTab ? "group" : undefined} aria-label={onSelectTab ? tabsLabel : undefined}>
          {tabs.map((label, index) => {
            if (!isOpen(index)) return null;
            const active = index === activeTab;
            const text = (
              <span className="bw-tab-label" id={active ? titleId : undefined}>
                {label}
              </span>
            );
            return onSelectTab ? (
              <button
                key={`${label}-${index}`}
                type="button"
                className="bw-tab"
                data-active={active ? "true" : undefined}
                aria-current={active ? "page" : undefined}
                aria-label={tabLabel?.(index)}
                // One tab stop for the strip: the arrow keys move between screens anyway.
                tabIndex={active ? 0 : -1}
                onClick={() => onSelectTab(index)}
              >
                <Icon className="bw-tab-icon" />
                {text}
              </button>
            ) : (
              <div key={`${label}-${index}`} className="bw-tab" data-active={active ? "true" : undefined}>
                <Icon className="bw-tab-icon" />
                {text}
              </div>
            );
          })}
        </div>
        <button type="button" className="bw-control bw-min" aria-label="Minimize" onClick={minimize}>
          <MinimizeIcon />
        </button>
        <button
          type="button"
          className="bw-control bw-max"
          aria-label={maximized ? "Restore" : "Maximize"}
          onClick={toggleMaximize}
        >
          {maximized ? <RestoreIcon /> : <MaximizeIcon />}
        </button>
        <button
          type="button"
          className="bw-control bw-close cert-dialog-close"
          aria-label="Close"
          onClick={onClose}
          autoFocus={closeAutoFocus}
        >
          <CloseIcon />
        </button>
        <button
          type="button"
          className="bw-nav bw-back"
          aria-label={backAction?.label ?? "Back"}
          disabled={!backAction?.onClick}
          onClick={backAction?.onClick}
        >
          <ArrowLeftIcon />
        </button>
        <button
          type="button"
          className="bw-nav bw-forward"
          aria-label={forwardAction?.label ?? "Forward"}
          disabled={!forwardAction?.onClick}
          onClick={forwardAction?.onClick}
        >
          <ArrowRightIcon />
        </button>
        <button type="button" className="bw-nav bw-reload" aria-label={reload.label} onClick={handleReload}>
          <ReloadIcon />
        </button>
        <input
          className="bw-address bw-url"
          type="text"
          // Chrome on iOS stamps __gcruniqueid on text fields before React hydrates (as on the contact
          // form): not ours, so it mustn't raise a hydration error.
          suppressHydrationWarning
          aria-label="Address"
          value={draft}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="go"
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => setDraft(shown)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              const typed = draft.trim();
              if (!typed || typed === slug) {
                // The page's own address: just load it again.
                setUnreachable(null);
                setDraft(slug);
                runLoad();
              } else {
                setUnreachable(typed);
                pageRef.current?.querySelectorAll("video").forEach((video) => video.pause());
                runLoad();
              }
              event.currentTarget.blur();
            } else if (event.key === "Escape" && draft !== shown) {
              // As in a browser: Escape undoes the edit first (the next one closes the viewer).
              event.preventDefault();
              setDraft(shown);
            }
          }}
        />
        {many ? (
          <button
            ref={countRef}
            type="button"
            className="bw-count"
            aria-label={`Show all tabs (${openTabs.length})`}
            aria-expanded={overview}
            onClick={() => (overview ? closeOverview() : openOverview())}
          >
            {openTabs.length}
          </button>
        ) : null}
        <span ref={lineRef} className="bw-load" aria-hidden="true" />
      </div>
      <div
        ref={pageRef}
        {...pageProps}
        className={`bw-page${pageProps?.className ? ` ${pageProps.className}` : ""}`}
        data-unreachable={unreachable !== null ? "true" : undefined}
      >
        {children}
        {unreachable !== null ? (
          // A browser's own "can't be reached" page, for an address the visitor typed (user request).
          <div className="bw-error" role="alert">
            <svg className="bw-error-icon" viewBox="0 0 18 22" aria-hidden="true" focusable="false">
              <path
                d="M2 1h10v1h1v1h1v1h1v1h1v1h1v15H1V1h1Zm0 1v18h14V7h-5V2H2Zm10 1v3h3v-1h-1V4h-1V3h-1ZM5 10h2v2H5Zm6 0h2v2h-2ZM6 16h6v1h1v1h-2v-1H7v1H5v-1h1Z"
                fill="currentColor"
              />
            </svg>
            <h2 className="bw-error-title">This site can’t be reached</h2>
            <p className="bw-error-text">Check if there is a typo in {unreachable}.</p>
            <p className="bw-error-code">DNS_PROBE_FINISHED_NXDOMAIN</p>
            <button type="button" className="bw-error-reload" onClick={handleReload}>
              Reload
            </button>
          </div>
        ) : null}
      </div>
      {overview ? (
        <div
          ref={overviewRef}
          className="bw-overview"
          role="group"
          aria-label={`${openTabs.length} tabs`}
          tabIndex={-1}
          onKeyDown={handleOverviewKeyDown}
        >
          <ul className="bw-cards">
            {openTabs.map((index) => {
              const thumb = tabThumbs?.[index];
              return (
                <li key={index} className="bw-card" data-card={index} data-active={index === activeTab ? "true" : undefined}>
                  <button
                    type="button"
                    className="bw-card-open"
                    aria-label={tabLabel?.(index) ?? tabs[index]}
                    aria-current={index === activeTab ? "page" : undefined}
                    onClick={() => closeOverview(index)}
                  >
                    <span className="bw-card-head">
                      <Icon className="bw-card-icon" />
                      <span className="bw-card-title">{tabs[index]}</span>
                    </span>
                    <span
                      className="bw-card-thumb"
                      // The screen's own shape, so the zoom into the page lands without a crop.
                      style={thumb ? { aspectRatio: `${thumb.width} / ${thumb.height}` } : undefined}
                    >
                      {thumb ? (
                        <Image src={thumb.src} alt="" width={thumb.width} height={thumb.height} sizes="50vw" draggable={false} />
                      ) : (
                        <Icon className="bw-card-placeholder" />
                      )}
                    </span>
                  </button>
                  {closableTabs ? (
                    <button
                      type="button"
                      className="bw-card-close"
                      aria-label={`Close tab: ${tabs[index]}`}
                      onClick={() => closeTab(index)}
                    >
                      <CloseIcon />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
