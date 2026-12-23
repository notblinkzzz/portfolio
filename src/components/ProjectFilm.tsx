"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { ProjectFilm as Film } from "@/types/content";
import { BrowserWindow } from "@/components/BrowserWindow";
import { ArrowRightIcon, ExpandIcon, PauseIcon, PlayIcon } from "@/components/Icon";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
/** The smaller encode is served here; keep in step with the layout's own breakpoint. */
const MOBILE_SOURCE_MEDIA = "(max-width: 900px)";
const IN_VIEW_THRESHOLD = 0.6;
/** How far a chapter bar may stray from the film (ms) before it is put back in step: under two pixels. */
const BAR_DRIFT_MS = 80;

type ProjectFilmProps =
  | { film: Film; variant: "hero" }
  | { film: Film; variant: "preview"; href: string; linkLabel: string };

/** null = no choice yet (autoplay rules apply); otherwise the visitor's last explicit choice. */
type Choice = "play" | "pause" | null;

/**
 * Silent product film (no audio track).
 * - Autoplays muted and loops while at least 60% visible; pauses off screen and in hidden tabs.
 * - A visible Pause/Play button (WCAG 2.2.2); an explicit pause sticks until the visitor plays again.
 * - Reduced motion: never autoplays; the poster shows until the visitor presses Play.
 * - "hero": chapter rail that seeks the film and tracks playback, plus a full-size dialog with controls,
 *   framed as a browser window (BrowserWindow): one tab per chapter (they track playback and seek),
 *   back/forward step between chapters, reload restarts the film.
 * - "preview" (Home): clicking the film pauses/plays it with a brief centred icon (no corner pill);
 *   only the "View capstone project" pill links to the case study.
 */
export function ProjectFilm(props: ProjectFilmProps) {
  const { film, variant } = props;
  const { chapters } = film;
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogVideoRef = useRef<HTMLVideoElement>(null);
  const chapterRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  /** Each chapter bar's fill: one animation as long as its chapter, played along with the film. */
  const barFills = useRef<Array<Animation | null>>([]);
  const syncChaptersRef = useRef<() => void>(() => {});
  const descriptionId = useId();

  const [reduced, setReduced] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [choice, setChoice] = useState<Choice>(null);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  /** The chapter playing in the full-size dialog (its tabs). */
  const [dialogChapter, setDialogChapter] = useState(0);
  /** Autoplay was refused by the browser: the visitor has to press Play. */
  const [blocked, setBlocked] = useState(false);
  /** Home preview: the centred icon that flashes after a click (keyed so each click restarts it). */
  const [flash, setFlash] = useState<{ icon: "play" | "pause"; key: number } | null>(null);

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        setInView(latest.intersectionRatio >= IN_VIEW_THRESHOLD);
        // Fully off screen: stop even a film the visitor started while it was partly visible.
        if (!latest.isIntersecting) videoRef.current?.pause();
      },
      { threshold: [0, IN_VIEW_THRESHOLD] },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const wantPlay = inView && pageVisible && !dialogOpen && (choice === "play" || (choice === null && !reduced));

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // React sets `muted` as a property only after hydration; autoplay policies need it before play().
    video.muted = true;
    if (wantPlay) {
      video.play().catch(() => {
        setPlaying(false);
        setBlocked(true);
      });
    } else {
      video.pause();
    }
  }, [wantPlay]);

  // Chapter state, on the film's own events: the active index re-renders, and the bars are put in step with
  // the film. Between events the playing chapter's bar fills on the compositor, so it stays smooth without
  // any script or restyling per frame.
  const syncChapters = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const time = video.currentTime;
    const end = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : film.duration;
    const index = chapters.reduce((found, chapter, i) => (time >= chapter.start ? i : found), 0);
    setActive((current) => (current === index ? current : index));

    const moving = !video.paused && !video.seeking && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    chapters.forEach((chapter, i) => {
      const bar = barRefs.current[i];
      if (!bar) return;
      const length = ((chapters[i + 1]?.start ?? end) - chapter.start) * 1000;
      const at = Math.min(length, Math.max(0, (time - chapter.start) * 1000));
      let fill = barFills.current[i];
      if (!fill || (fill.effect as KeyframeEffect).target !== bar) {
        fill = bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: length, fill: "both" });
        fill.pause();
        barFills.current[i] = fill;
      } else if (fill.effect?.getTiming().duration !== length) {
        fill.effect?.updateTiming({ duration: length });
      }
      if (i === index && moving && at < length) {
        // A full bar means the next chapter has begun.
        fill.onfinish = syncChaptersRef.current;
        if (fill.playState !== "running" || Math.abs(Number(fill.currentTime) - at) > BAR_DRIFT_MS) {
          fill.currentTime = at;
          fill.play();
        }
      } else {
        fill.onfinish = null;
        if (fill.playState !== "paused") fill.pause();
        if (fill.currentTime !== at) fill.currentTime = at;
      }
    });
  }, [chapters, film.duration]);
  useEffect(() => {
    syncChaptersRef.current = syncChapters;
  }, [syncChapters]);

  function play() {
    setChoice("play");
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => setPlaying(false));
  }

  function pause() {
    setChoice("pause");
    videoRef.current?.pause();
  }

  /** Home preview: clicking the film toggles it and flashes the matching icon in the centre. */
  function toggleFromFilm() {
    const next = playing ? "pause" : "play";
    if (playing) pause();
    else play();
    setFlash((current) => ({ icon: next, key: (current?.key ?? 0) + 1 }));
  }

  function seek(index: number) {
    const video = videoRef.current;
    const chapter = chapters[index];
    if (!video || !chapter) return;
    video.currentTime = chapter.start;
    syncChapters();
    play();
  }

  function handleChapterKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = (index + (event.key === "ArrowRight" ? 1 : -1) + chapters.length) % chapters.length;
    seek(next);
    chapterRefs.current[next]?.focus();
  }

  // Full-size dialog (hero only): carries the current time across in both directions.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      document.documentElement.removeAttribute("data-dialog-open");
      const big = dialogVideoRef.current;
      const inline = videoRef.current;
      if (big) {
        big.pause();
        if (inline && Number.isFinite(big.currentTime)) inline.currentTime = big.currentTime;
      }
      setDialogOpen(false);
    };
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      document.documentElement.removeAttribute("data-dialog-open");
    };
  }, []);

  function openDialog() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setDialogOpen(true);
    document.documentElement.setAttribute("data-dialog-open", "true");
    dialog.showModal();
    const big = dialogVideoRef.current;
    if (big) {
      big.muted = true;
      big.currentTime = videoRef.current?.currentTime ?? 0;
      big.play().catch(() => undefined);
    }
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  const chapterAt = useCallback(
    (time: number) => chapters.reduce((found, chapter, index) => (time >= chapter.start ? index : found), 0),
    [chapters],
  );

  // The dialog's tabs follow its film.
  useEffect(() => {
    const big = dialogVideoRef.current;
    if (!big) return;
    const update = () => setDialogChapter(chapterAt(big.currentTime));
    big.addEventListener("timeupdate", update);
    big.addEventListener("seeked", update);
    return () => {
      big.removeEventListener("timeupdate", update);
      big.removeEventListener("seeked", update);
    };
  }, [chapterAt]);

  function seekDialog(index: number) {
    const big = dialogVideoRef.current;
    const chapter = chapters[index];
    if (!big || !chapter) return;
    big.currentTime = chapter.start;
    setDialogChapter(index);
    big.play().catch(() => undefined);
  }

  const state = playing ? "playing" : "paused";
  const toggleLabel = playing ? "Pause film" : "Play film";
  const ToggleIcon = playing ? PauseIcon : PlayIcon;

  const video = (className: string, describe: boolean) => (
    <video
      ref={videoRef}
      className={className}
      muted
      loop
      playsInline
      preload="metadata"
      poster={film.poster}
      width={film.width}
      height={film.height}
      aria-label={describe ? film.label : undefined}
      aria-describedby={describe ? descriptionId : undefined}
      aria-hidden={describe ? undefined : true}
      tabIndex={-1}
      disablePictureInPicture
      onPlay={() => setPlaying(true)}
      onPause={() => {
        setPlaying(false);
        syncChapters();
      }}
      onPlaying={syncChapters}
      onWaiting={syncChapters}
      onTimeUpdate={syncChapters}
      onSeeked={syncChapters}
    >
      <source src={film.srcMobile} type="video/mp4" media={MOBILE_SOURCE_MEDIA} />
      <source src={film.src} type="video/mp4" />
    </video>
  );

  if (variant === "preview") {
    // The film itself is the Pause/Play control; only the CTA pill navigates to the case study.
    // A persistent Play badge shows when the film can't start on its own (reduced motion, blocked autoplay).
    const cue = !playing && choice === null && (reduced || blocked);
    const FlashIcon = flash?.icon === "pause" ? PauseIcon : PlayIcon;
    return (
      <div className="project-preview project-film-preview" data-variant="featured" data-reveal="media" data-line-reveal="off">
        <div ref={rootRef} className="project-preview-stage" data-playing={state}>
          <div className="project-preview-media">
            <span className="project-preview-frame">
              {video("project-preview-video", false)}
              <button type="button" className="project-film-hit" aria-label={toggleLabel} onClick={toggleFromFilm}>
                {cue ? (
                  <span className="project-film-flash" data-cue="play" aria-hidden="true">
                    <PlayIcon />
                  </span>
                ) : flash ? (
                  <span
                    key={flash.key}
                    className="project-film-flash"
                    data-flash="on"
                    aria-hidden="true"
                    onAnimationEnd={() => setFlash(null)}
                  >
                    <FlashIcon />
                  </span>
                ) : null}
              </button>
            </span>
            <Link href={props.href} className="project-preview-action" aria-label={props.linkLabel}>
              View capstone project <span className="project-preview-action-icon" aria-hidden="true"><ArrowRightIcon /></span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="case-film" data-reveal="media" data-line-reveal="off" data-playing={state}>
      <div ref={rootRef} className="case-film-frame">
        {video("case-film-video", true)}
        <button type="button" className="case-film-pill case-film-toggle" aria-label={toggleLabel} onClick={playing ? pause : play}>
          <ToggleIcon />
          <span aria-hidden="true">{playing ? "Pause" : "Play"}</span>
        </button>
        <button
          type="button"
          className="case-film-pill case-film-expand"
          aria-haspopup="dialog"
          aria-label="Expand film"
          onClick={openDialog}
        >
          <span aria-hidden="true">Expand</span>
          <ExpandIcon />
        </button>
      </div>

      <ol className="case-film-chapters" aria-label="Film chapters" style={{ "--chapters": chapters.length } as CSSProperties}>
        {chapters.map((chapter, index) => (
          <li key={chapter.label}>
            <button
              ref={(element) => {
                chapterRefs.current[index] = element;
              }}
              type="button"
              className="case-film-chapter"
              aria-current={index === active ? "step" : undefined}
              tabIndex={index === active ? 0 : -1}
              onClick={() => seek(index)}
              onKeyDown={(event) => handleChapterKeyDown(event, index)}
            >
              <span className="case-film-bar" aria-hidden="true">
                <span
                  ref={(element) => {
                    barRefs.current[index] = element;
                  }}
                />
              </span>
              <span className="case-film-chapter-number">{index + 1}</span>{" "}
              <span className="case-film-chapter-label">{chapter.label}</span>
            </button>
          </li>
        ))}
      </ol>

      <p id={descriptionId} className="visually-hidden">{film.description}</p>

      <dialog
        ref={dialogRef}
        className="cert-dialog case-film-dialog"
        data-wide="true"
        aria-label={film.label}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
      >
        <BrowserWindow
          tabs={chapters.map((chapter) => chapter.label)}
          activeTab={dialogChapter}
          onSelectTab={seekDialog}
          tabsLabel="Film chapters"
          tabLabel={(index) => `Chapter ${index + 1}: ${chapters[index].label}`}
          tabIcon="film"
          address={film.description}
          back={{ label: "Previous chapter", onClick: dialogChapter > 0 ? () => seekDialog(dialogChapter - 1) : undefined }}
          forward={{
            label: "Next chapter",
            onClick: dialogChapter < chapters.length - 1 ? () => seekDialog(dialogChapter + 1) : undefined,
          }}
          reload={{ label: "Restart film", onClick: () => seekDialog(0) }}
          onClose={closeDialog}
          getOrigin={() => rootRef.current}
          loadKey="film"
          closeAutoFocus
        >
          <video
            ref={dialogVideoRef}
            className="case-film-dialog-video"
            controls
            muted
            loop
            playsInline
            preload="none"
            poster={film.poster}
            width={film.width}
            height={film.height}
            aria-describedby={descriptionId}
          >
            <source src={film.src} type="video/mp4" />
          </video>
        </BrowserWindow>
      </dialog>
    </div>
  );
}
