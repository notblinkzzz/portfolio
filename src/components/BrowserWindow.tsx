"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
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

  const many = tabs.length > 1;

  return (
    <div ref={rootRef} className="cert-dialog-panel bw" data-line-reveal="off">
      <div className="bw-chrome">
        <div className="bw-tabs" role={onSelectTab ? "group" : undefined} aria-label={onSelectTab ? tabsLabel : undefined}>
          {tabs.map((label, index) => {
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
        <button type="button" className="bw-nav bw-back" aria-label={back?.label ?? "Back"} disabled={!back?.onClick} onClick={back?.onClick}>
          <ArrowLeftIcon />
        </button>
        <button
          type="button"
          className="bw-nav bw-forward"
          aria-label={forward?.label ?? "Forward"}
          disabled={!forward?.onClick}
          onClick={forward?.onClick}
        >
          <ArrowRightIcon />
        </button>
        <button type="button" className="bw-nav bw-reload" aria-label={reload.label} onClick={handleReload}>
          <ReloadIcon />
        </button>
        <input
          className="bw-address bw-url"
          type="text"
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
          <span className="bw-count" aria-hidden="true">
            {tabs.length}
          </span>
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
    </div>
  );
}
