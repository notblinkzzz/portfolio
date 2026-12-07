"use client";

import { useEffect, useState } from "react";
import { ArrowDownIcon } from "@/components/Icon";

/** "Scroll to explore" link; `href` names the section it jumps to. */
export function ScrollCue({ href = "#featured-work" }: { href?: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const update = () => setHidden(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <a
      className="scroll-cue"
      data-line-reveal="off"
      data-hidden={hidden}
      href={href}
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : 0}
    >
      <span>Scroll to explore</span>
      <span className="scroll-cue-line" aria-hidden="true" />
      <ArrowDownIcon />
    </a>
  );
}
