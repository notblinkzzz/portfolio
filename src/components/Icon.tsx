import type { SVGProps } from "react";

/**
 * Small monochrome stroke icons. Used instead of Unicode arrows (↗ → ↓ ×), which iOS can
 * render as colour emoji. They inherit the text colour and scale with font size (1em).
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, "children">;

function BaseIcon({ className, children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className ? `icon ${className}` : "icon"}
      {...props}
    >
      {children}
    </svg>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </BaseIcon>
  );
}

/** A counter-clockwise arrow: "start over" / back to the beginning. */
export function RestartIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3.5 3.5V8H8" />
    </BaseIcon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 12h16" />
      <path d="m14 6 6 6-6 6" />
    </BaseIcon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M20 12H4" />
      <path d="m10 6-6 6 6 6" />
    </BaseIcon>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 4v16" />
      <path d="m6 14 6 6 6-6" />
    </BaseIcon>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 20V4" />
      <path d="m6 10 6-6 6 6" />
    </BaseIcon>
  );
}

/**
 * Copy glyph that morphs into a check mark: CSS (keyed on the copy button's data-state) shrinks
 * the two squares away and draws the check in, then reverses.
 */
export function CopyCheckIcon(props: IconProps) {
  return (
    <BaseIcon {...props} className={props.className ? `copy-check ${props.className}` : "copy-check"}>
      <g className="copy-check-copy">
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15V6a2 2 0 0 1 2-2h8" />
      </g>
      <path className="copy-check-tick" d="M5 12.5 10 17.5 19 7" pathLength={1} />
    </BaseIcon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h8" />
    </BaseIcon>
  );
}

export function SunIcon(props: IconProps) {
  return (
    // Bold to sit beside the 800-weight header labels: solid core, thick short rays.
    <BaseIcon strokeWidth={3.2} {...props}>
      <circle cx="12" cy="12" r="4.6" fill="currentColor" stroke="none" />
      <path d="M12 1.8v2.4M12 19.8v2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M1.8 12h2.4M19.8 12h2.4M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" />
    </BaseIcon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <BaseIcon strokeWidth={1.5} {...props}>
      <path d="M21 14.2A9 9 0 0 1 9.8 3a9 9 0 1 0 11.2 11.2Z" fill="currentColor" />
    </BaseIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </BaseIcon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor" />
    </BaseIcon>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 5v14" />
      <path d="M16 5v14" />
    </BaseIcon>
  );
}

export function ExpandIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M14 4h6v6" />
      <path d="M10 20H4v-6" />
      <path d="M20 4l-7 7" />
      <path d="M4 20l7-7" />
    </BaseIcon>
  );
}

/** Browser-window controls (the media viewers' window frame, BrowserWindow). Thinner strokes, like a
 * desktop window's title-bar glyphs. */
export function MinimizeIcon(props: IconProps) {
  return (
    <BaseIcon strokeWidth={1.75} {...props}>
      <path d="M5 12h14" />
    </BaseIcon>
  );
}

export function MaximizeIcon(props: IconProps) {
  return (
    <BaseIcon strokeWidth={1.75} {...props}>
      <rect x="5" y="5" width="14" height="14" rx="1" />
    </BaseIcon>
  );
}

/** Two overlapping squares: restore a maximized window. */
export function RestoreIcon(props: IconProps) {
  return (
    <BaseIcon strokeWidth={1.75} {...props}>
      <rect x="4" y="8" width="12" height="12" rx="1" />
      <path d="M8 8V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-3" />
    </BaseIcon>
  );
}

/** A clockwise arrow: reload. */
export function ReloadIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
      <path d="M20.5 3.5V8H16" />
    </BaseIcon>
  );
}

/** A small picture frame: the tab icon for an image. */
export function ImageIcon(props: IconProps) {
  return (
    <BaseIcon strokeWidth={1.75} {...props}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m20.5 16-5-5-9 8.5" />
    </BaseIcon>
  );
}
