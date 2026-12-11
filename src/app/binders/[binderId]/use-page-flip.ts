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
/** The pages that flip by on the way from one unit to another: all, or the first and last few. */
function riffle(from: number, to: number): number[] {
  const dir = to > from ? 1 : -1;
  const far = Math.abs(to - from);
  const steps = Array.from({ length: far }, (_, i) => i).filter((i) => far <= 9 || i < 5 || i >= far - 4);
  return steps.map((i) => from + dir * i);
}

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
  /** Where a run of page turns is heading. */
  const [seeking, setSeeking] = useState<number | null>(null);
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

  /** Flips through the pages to a unit, slowing down towards the end. */
  const seek = useCallback(
    (target: number, onArrive?: () => void) => {
      if (drag.current?.dir) return;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      drag.current = null;
      const to = Math.min(count - 1, Math.max(0, target));
      const steps = riffle(current, to);
      if (steps.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setFlip(null);
        if (to !== current) onCommitRef.current(to);
        onArrive?.();
        return;
      }
      setSeeking(to);
      const forward = to > current;
      const durations = steps.map((_, i) => (i === steps.length - 1 ? 720 : i === steps.length - 2 ? 380 : i === 0 ? 420 : 210));
      let i = 0;
      let start: number | null = null;
      const step = (now: number) => {
        start ??= now;
        let p = (now - start) / durations[i];
        while (p >= 1) {
          start += durations[i];
          i++;
          if (i === steps.length) {
            frame.current = null;
            setFlip(null);
            setSeeking(null);
            onCommitRef.current(to);
            onArrive?.();
            return;
          }
          p = (now - start) / durations[i];
        }
        const last = i === steps.length - 1;
        const t = last ? easeOutCubic(p) : i === 0 ? p * p * (3 - 2 * p) : p;
        setFlip(forward ? { a: steps[i], t } : { a: steps[i] - 1, t: 1 - t });
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [count, current, setFlip],
  );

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

  return { flip, next, prev, seek, seeking, canNext, canPrev, handlers };
}
