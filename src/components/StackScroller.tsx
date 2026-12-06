"use client";

import { useEffect, useRef, type PointerEvent } from "react";

interface StackScrollerProps {
  items: string[];
  label: string;
}

/**
 * One-line tag row that scrolls sideways (swipe, trackpad, Shift+wheel, keyboard, or mouse drag).
 * The edge with more content fades out, so the row hints that it continues.
 */
export function StackScroller({ items, label }: StackScrollerProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; left: number; moved: boolean } | null>(null);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      scroller.dataset.fadeStart = String(scroller.scrollLeft > 2);
      scroller.dataset.fadeEnd = String(scroller.scrollLeft < max - 2);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  // Mouse users can drag the row; touch and trackpads scroll natively.
  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    dragRef.current = { x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const distance = event.clientX - drag.x;
    if (!drag.moved && Math.abs(distance) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "true";
    }
    event.currentTarget.scrollLeft = drag.left - distance;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    dragRef.current = null;
    delete event.currentTarget.dataset.dragging;
  }

  return (
    <div
      ref={scrollerRef}
      className="stack-scroller"
      role="region"
      aria-label={label}
      tabIndex={0}
      data-fade-start="false"
      data-fade-end="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <ul className="project-card-stack">
        {items.map((item, index) => (
          <li key={item}>
            {item}
            {index < items.length - 1 ? (
              <span className="project-card-stack-sep" aria-hidden="true">·</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
