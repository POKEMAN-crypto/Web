"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

/**
 * A page turn in progress between unit `a` and unit `a + 1` (a unit is a
 * two-page spread on wide screens, a single page on narrow ones).
 * t = 0 shows unit a, t = 1 shows unit a + 1.
 */
export interface Flip {
  a: number;
  t: number;
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  span: number;
  dir: "next" | "prev" | null;
}

const DRAG_START_PX = 10;
const COMMIT_FRACTION = 0.25;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;

/**
 * Page turning for the binder: animated next/prev, drag or swipe to turn
 * (the page follows the pointer), and arrow keys. Honours reduced motion.
 */
export function usePageFlip(
  count: number,
  current: number,
  onCommit: (unit: number) => void,
  /** True while something else owns the pointer (a card being dragged): no swipe turns then. */
  isBlocked: () => boolean = () => false,
) {
  const [flip, setFlipState] = useState<Flip | null>(null);
  const flipRef = useRef<Flip | null>(null);
  const frame = useRef<number | null>(null);
  const drag = useRef<DragState | null>(null);
  const suppressClick = useRef(false);
  const onCommitRef = useRef(onCommit);
  useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  const setFlip = useCallback((value: Flip | null) => {
    flipRef.current = value;
    setFlipState(value);
  }, []);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  /** Animates the current turn to t = target, then lands on that unit. */
  const settle = useCallback(
    (from: Flip, target: 0 | 1) => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const duration = reduced ? 0 : Math.max(180, 700 * Math.abs(target - from.t));
      const start = performance.now();
      const step = (now: number) => {
        const p = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
        if (p < 1) {
          setFlip({ a: from.a, t: from.t + (target - from.t) * easeOutCubic(p) });
          frame.current = requestAnimationFrame(step);
        } else {
          frame.current = null;
          setFlip(null);
          onCommitRef.current(from.a + target);
        }
      };
      frame.current = requestAnimationFrame(step);
    },
    [setFlip],
  );

  const canNext = current < count - 1;
  const canPrev = current > 0;

  const next = useCallback(() => {
    if (flipRef.current || !canNext) return;
    settle({ a: current, t: 0 }, 1);
  }, [canNext, current, settle]);

  const prev = useCallback(() => {
    if (flipRef.current || !canPrev) return;
    settle({ a: current - 1, t: 1 }, 0);
  }, [canPrev, current, settle]);

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (flipRef.current || isBlocked() || (e.pointerType === "mouse" && e.button !== 0)) return;
      drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, span: e.currentTarget.clientWidth * 0.8, dir: null };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (isBlocked()) {
        // A card was lifted from under this pointer: it is a card drag, not a page turn.
        drag.current = null;
        const f = flipRef.current;
        if (d.dir && f) settle(f, d.dir === "next" ? 0 : 1);
        return;
      }
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.dir) {
        if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy)) {
          // Mostly vertical: it's a scroll, not a page turn.
          if (Math.abs(dy) > DRAG_START_PX) drag.current = null;
          return;
        }
        const dir = dx < 0 ? "next" : "prev";
        if ((dir === "next" && !canNext) || (dir === "prev" && !canPrev)) {
          drag.current = null;
          return;
        }
        d.dir = dir;
        try {
          // Keep receiving moves when the pointer leaves the binder mid-turn.
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // The pointer is already gone; pointerup/cancel will settle the turn.
        }
      }
      const progress = clamp01(Math.abs(dx) / d.span);
      const forward = d.dir === "next" ? dx < 0 : dx > 0;
      const amount = forward ? progress : 0;
      setFlip(d.dir === "next" ? { a: current, t: amount } : { a: current - 1, t: 1 - amount });
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      drag.current = null;
      const f = flipRef.current;
      if (!d.dir || !f) return;
      // A drag ends with a click on whatever is under the pointer; swallow it.
      suppressClick.current = true;
      setTimeout(() => {
        suppressClick.current = false;
      }, 0);
      if (d.dir === "next") settle(f, f.t > COMMIT_FRACTION ? 1 : 0);
      else settle(f, f.t < 1 - COMMIT_FRACTION ? 0 : 1);
    },
    onPointerCancel(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      drag.current = null;
      const f = flipRef.current;
      if (d.dir && f) settle(f, d.dir === "next" ? 0 : 1);
    },
    onClickCapture(e: MouseEvent<HTMLElement>) {
      if (!suppressClick.current) return;
      e.preventDefault();
      e.stopPropagation();
    },
    onDragStart(e: MouseEvent<HTMLElement>) {
      e.preventDefault(); // no ghost image when dragging across a card
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    },
  };

  return { flip, next, prev, canNext, canPrev, handlers };
}
