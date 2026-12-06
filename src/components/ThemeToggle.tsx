"use client";

import { useEffect, useRef } from "react";
import { MoonIcon, SunIcon } from "@/components/Icon";

const STORAGE_KEY = "johanne-portfolio-theme";

export function ThemeToggle() {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    if (buttonRef.current) {
      buttonRef.current.dataset.current = current;
      buttonRef.current.setAttribute("aria-pressed", String(current === "light"));
    }
  }, []);

  function toggleTheme() {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const nextTheme = current === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem(STORAGE_KEY, nextTheme);
    if (buttonRef.current) {
      buttonRef.current.dataset.current = nextTheme;
      buttonRef.current.setAttribute("aria-pressed", String(nextTheme === "light"));
    }
  }

  return (
    <button
      ref={buttonRef}
      className="theme-toggle"
      type="button"
      aria-pressed="false"
      aria-label="Toggle color theme"
      data-current="dark"
      onClick={toggleTheme}
    >
      {/* Sun in dark mode (switch to light), moon in light mode; CSS picks one from html[data-theme]. */}
      <span className="theme-icon" aria-hidden="true">
        <SunIcon className="theme-icon-sun" />
        <MoonIcon className="theme-icon-moon" />
      </span>
      <span>Theme</span>
    </button>
  );
}
