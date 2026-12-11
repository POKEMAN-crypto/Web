"use client";

import { useCallback, useDeferredValue, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { animateRiffle, pause, picturesReady, riffleTurns, type Riffle } from "./riffle";
import { animateTurn, poseTurn, type Turn } from "./turn";

/**
 * A cover turning between unit `a` and unit `a + 1` (a unit is a two-page
 * spread on wide screens, a single page on narrow ones).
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
  /** The turn it makes, and the page it holds (null: a cover). */
  a: number;
  page: Turn | null;
}

const DRAG_START_PX = 10;
const COMMIT_FRACTION = 0.25;

const COVER_MS = 900;
const TURN_MS = 700;
/** While others are still in the air. */
const FAST_TURN_MS = 520;
/** Pages land this far apart at least. */
const LAND_GAP_MS = 80;
const MOST_IN_AIR = 6;
/** How many sheets are kept ready on either side. */
const READY = 2;
const TURN_EASING = "cubic-bezier(0.4, 0, 0.6, 0.96)";
/** Let go of mid-turn, a page carries on without stopping first. */
const RELEASE_EASING = "cubic-bezier(0.25, 0.6, 0.5, 0.96)";

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);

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
  /** The first and last units are covers, which open before pages turn. */
  coverFirst = false,
  /** Keeps the neighbouring sheets ready to turn. */
  ready = false,
) {
  const [flip, setFlipState] = useState<Flip | null>(null);
  const flipRef = useRef<Flip | null>(null);
  const frame = useRef<number | null>(null);
  const drag = useRef<DragState | null>(null);
  const suppressClick = useRef(false);
  /** A run of page turns, the element its sheets are in, and where it was asked to go. */
  const [riffle, setRiffle] = useState<Riffle | null>(null);
  const riffleLayer = useRef<HTMLDivElement>(null);
  const riffling = useRef<{ target: number; onArrive?: () => void } | null>(null);
  const onCommitRef = useRef(onCommit);
  useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  const setFlip = useCallback((value: Flip | null) => {
    flipRef.current = value;
    setFlipState(value);
  }, []);

  /** Pages (not covers) being turned by hand, the element their sheets are in, and how far the held one is. */
  const [turns, setTurnsState] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const turnLayer = useRef<HTMLDivElement>(null);
  const heldAt = useRef(0);
  const turnId = useRef(0);
  /** When the last page in the air lands. */
  const lastLanding = useRef(0);
  /** Asked for while it couldn't be done yet. */
  const queued = useRef<"next" | "prev" | { target: number; onArrive?: () => void } | null>(null);
  const setTurns = useCallback((value: Turn[]) => {
    turnsRef.current = value;
    setTurnsState(value);
  }, []);
  const inAir = useCallback(() => turnsRef.current.filter((t) => !t.landed), []);
  const leafOf = useCallback((a: number) => turnLayer.current?.querySelector<HTMLElement>(`[data-leaf="${a}"]`) ?? null, []);
  /** The unit turned to so far, and the one the still pages show: they follow once nothing's in the air. */
  const unitRef = useRef(current);
  const openRef = useRef(current);
  useLayoutEffect(() => {
    unitRef.current = current;
    openRef.current = current;
  }, [current]);
  const headed = useCallback(() => {
    const last = inAir().findLast((t) => t.goal !== null);
    return last ? last.a + last.goal! : unitRef.current;
  }, [inAir]);

  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  const isCover = useCallback((a: number) => coverFirst && (a === 0 || a === count - 2), [coverFirst, count]);

  /** Turns a sheet the rest of the way, then lands on its unit. */
  const fly = useCallback(
    async (turn: Turn & { goal: 0 | 1 }, t: number, ms: number, easing: string) => {
      const now = performance.now();
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // In the order they left.
      const time = calm ? 0 : Math.max(ms, lastLanding.current + LAND_GAP_MS - now);
      lastLanding.current = now + time;
      const leaf = leafOf(turn.a);
      if (leaf) await animateTurn(leaf, t, turn.goal, time, easing);
      if (gone.current) return;
      const landing = leafOf(turn.a);
      if (landing) poseTurn(landing, turn.goal);
      if (turn.goal !== turn.from) unitRef.current = turn.a + turn.goal;
      const all = turnsRef.current.map((other) => (other.id === turn.id ? { ...other, landed: true } : other));
      if (all.some((other) => !other.landed)) {
        // The pages keep coming: leave the rest for when they stop.
        setTurns(all.filter((other) => !other.landed || Math.abs(other.a - turn.a) <= READY));
        return;
      }
      setTurns(all);
      if (unitRef.current !== openRef.current) onCommitRef.current(unitRef.current);
      // The still pages underneath get a moment to draw.
      await pause(120);
      if (!gone.current && turnsRef.current.every((other) => other.landed)) setTurns([]);
    },
    [leafOf, setTurns],
  );

  /** Lifts the page between units a and a + 1. */
  const liftPage = useCallback(
    (a: number, from: 0 | 1, goal: 0 | 1 | null) => {
      const turn: Turn = { id: ++turnId.current, a, base: turnsRef.current[0]?.base ?? openRef.current, from, goal, landed: false };
      setTurns([...turnsRef.current.filter((t) => t.a !== a), turn]);
      return turn;
    },
    [setTurns],
  );

  // A lifted sheet starts moving as soon as it's there.
  const started = useRef(0);
  useLayoutEffect(() => {
    for (const turn of turns) {
      if (turn.id <= started.current) continue;
      started.current = turn.id;
      const leaf = leafOf(turn.a);
      const { goal } = turn;
      if (leaf) poseTurn(leaf, goal === null ? heldAt.current : turn.from);
      if (goal !== null) void fly({ ...turn, goal }, turn.from, turns.length > 1 ? FAST_TURN_MS : TURN_MS, TURN_EASING);
    }
  }, [turns, leafOf, fly]);

  /** True if the page between a and a + 1 can't be turned until others have landed. */
  const mustWait = useCallback(
    (a: number, goal: 0 | 1) => {
      const air = inAir();
      return air.length >= MOST_IN_AIR || (air.length > 0 && isCover(a)) || air.some((t) => t.a === a || t.goal !== goal);
    },
    [inAir, isCover],
  );

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  /** Animates the current turn to t = target, then lands on that unit. */
  const settle = useCallback(
    (from: Flip, target: 0 | 1, smooth = false) => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const duration = reduced ? 0 : Math.max(180, (smooth ? COVER_MS : 700) * Math.abs(target - from.t));
      const start = performance.now();
      const step = (now: number) => {
        const p = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
        if (p < 1) {
          setFlip({ a: from.a, t: from.t + (target - from.t) * (smooth ? easeInOut(p) : easeOutCubic(p)) });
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

  // Where the turns so far lead.
  const lastTurn = turns.findLast((t) => t.goal !== null);
  const head = lastTurn ? lastTurn.a + lastTurn.goal! : current;
  const canNext = head < count - 1;
  const canPrev = head > 0;

  /** Turns one page; once those turning the other way have landed, if there are any. */
  const step = useCallback(
    (dir: "next" | "prev") => {
      if (flipRef.current || riffling.current || drag.current?.dir) return;
      const forward = dir === "next";
      const goal = forward ? 1 : 0;
      const a = headed() - (forward ? 0 : 1);
      if (a < 0 || a >= count - 1) return;
      if (mustWait(a, goal)) queued.current = dir;
      else if (isCover(a)) settle({ a, t: forward ? 0 : 1 }, goal, true);
      else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onCommitRef.current(a + goal);
      else liftPage(a, forward ? 0 : 1, goal);
    },
    [count, headed, mustWait, isCover, settle, liftPage],
  );
  const next = useCallback(() => step("next"), [step]);
  const prev = useCallback(() => step("prev"), [step]);
  /** For a card held at the binder's edge: one page at a time. */
  const turnOne = useCallback(
    (dir: "next" | "prev") => {
      if (turnsRef.current.length === 0) step(dir);
    },
    [step],
  );

  /** Flips through the pages to a unit: the cover first if it's closed, then a run of sheets. */
  const seek = useCallback(
    (target: number, onArrive?: () => void) => {
      if (drag.current?.dir) return;
      if (riffling.current) {
        riffling.current = { target, onArrive };
        return;
      }
      if (inAir().length > 0) {
        queued.current = { target, onArrive };
        return;
      }
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      drag.current = null;
      setFlip(null);
      const to = Math.min(count - 1, Math.max(0, target));
      if (to === current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        if (to !== current) onCommitRef.current(to);
        onArrive?.();
        return;
      }
      riffling.current = { target: to, onArrive };
      const from = !coverFirst ? current : current === 0 ? 1 : current === count - 1 ? count - 2 : current;
      setRiffle({ from, to, forward: to > from, turns: riffleTurns(from, to), phase: "ready" });
    },
    [count, current, coverFirst, setFlip, inAir],
  );

  const runRiffle = useEffectEvent(async (run: Riffle, isGone: () => boolean, animations: Animation[]) => {
    const start = current;
    await picturesReady(riffleLayer.current, 600);
    if (isGone()) return;
    if (run.from !== start) {
      const open = run.from > start;
      await new Promise<void>((done) => {
        let began: number | null = null;
        const step = (now: number) => {
          if (isGone()) return done();
          began ??= now;
          const p = Math.min(1, (now - began) / 900);
          const t = easeInOut(p);
          setFlip(open ? { a: start, t } : { a: run.from, t: 1 - t });
          if (p < 1) frame.current = requestAnimationFrame(step);
          else {
            frame.current = null;
            done();
          }
        };
        frame.current = requestAnimationFrame(step);
      });
      if (isGone()) return;
      setFlip(null);
      onCommitRef.current(run.from);
    }
    if (run.turns.length > 0) {
      setRiffle({ ...run, phase: "turning" });
      // The sheets have to be in place before they move.
      await pause(50);
      if (isGone() || !riffleLayer.current) return;
      animations.push(...animateRiffle(riffleLayer.current, run));
      await Promise.all(animations.map((a) => a.finished)).catch(() => {});
      if (isGone()) return;
      onCommitRef.current(run.to);
      setRiffle({ ...run, phase: "landed" });
      // The still pages underneath get a moment to draw.
      await pause(120);
      if (isGone()) return;
    }
    const wish = riffling.current;
    riffling.current = null;
    setRiffle(null);
    // Somewhere else was asked for meanwhile: straight there.
    if (wish && wish.target !== run.to) onCommitRef.current(Math.min(count - 1, Math.max(0, wish.target)));
    wish?.onArrive?.();
  });

  // One run per riffle, through all its phases.
  const riffleKey = riffle ? `${riffle.from}>${riffle.to}` : null;
  const startRiffle = useEffectEvent((isGone: () => boolean, animations: Animation[]) => {
    if (riffle) void runRiffle(riffle, isGone, animations);
  });
  useEffect(() => {
    if (!riffleKey) return;
    let gone = false;
    const animations: Animation[] = [];
    startRiffle(() => gone, animations);
    return () => {
      gone = true;
      animations.forEach((a) => a.cancel());
    };
  }, [riffleKey]);

  const runQueued = useEffectEvent(() => {
    // What still can't be done queues itself again.
    const wish = queued.current;
    queued.current = null;
    if (wish === "next" || wish === "prev") step(wish);
    else if (wish) seek(wish.target, wish.onArrive);
  });
  useEffect(() => {
    runQueued();
  }, [turns]);

  /** Lets go of what the pointer was turning. */
  function release(page: Turn | null, goal: 0 | 1) {
    if (page) {
      const loose = { ...page, goal };
      setTurns(turnsRef.current.map((t) => (t.id === page.id ? loose : t)));
      const t = heldAt.current;
      void fly(loose, t, Math.max(200, TURN_MS * Math.abs(goal - t)), RELEASE_EASING);
    } else if (flipRef.current) settle(flipRef.current, goal);
  }

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (flipRef.current || riffling.current || isBlocked() || (e.pointerType === "mouse" && e.button !== 0)) return;
      drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, span: e.currentTarget.clientWidth * 0.8, dir: null, a: 0, page: null };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (isBlocked()) {
        // A card was lifted from under this pointer: it is a card drag, not a page turn.
        drag.current = null;
        if (d.dir) release(d.page, d.dir === "next" ? 0 : 1);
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
        const a = headed() - (dir === "next" ? 0 : 1);
        if (a < 0 || a >= count - 1) {
          drag.current = null;
          return;
        }
        if (mustWait(a, dir === "next" ? 1 : 0)) {
          drag.current = null;
          queued.current = dir;
          return;
        }
        d.a = a;
        d.dir = dir;
        try {
          // Keep receiving moves when the pointer leaves the binder mid-turn.
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // The pointer is already gone; pointerup/cancel will settle the turn.
        }
        if (!isCover(a)) {
          heldAt.current = dir === "next" ? 0 : 1;
          d.page = liftPage(a, dir === "next" ? 0 : 1, null);
        }
      }
      const progress = clamp01(Math.abs(dx) / d.span);
      const forward = d.dir === "next" ? dx < 0 : dx > 0;
      const amount = forward ? progress : 0;
      const t = d.dir === "next" ? amount : 1 - amount;
      if (d.page) {
        heldAt.current = t;
        const leaf = leafOf(d.a);
        if (leaf) poseTurn(leaf, t);
      } else setFlip({ a: d.a, t });
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      drag.current = null;
      const t = d.page ? heldAt.current : flipRef.current?.t;
      if (!d.dir || t === undefined) return;
      // A drag ends with a click on whatever is under the pointer; swallow it.
      suppressClick.current = true;
      setTimeout(() => {
        suppressClick.current = false;
      }, 0);
      if (d.dir === "next") release(d.page, t > COMMIT_FRACTION ? 1 : 0);
      else release(d.page, t < 1 - COMMIT_FRACTION ? 0 : 1);
    },
    onPointerCancel(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      drag.current = null;
      if (d.dir) release(d.page, d.dir === "next" ? 0 : 1);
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

  // The sheets to have: those turning and, when there's time to draw them, some to either side.
  const air = turns.filter((t) => !t.landed);
  const readyAt = useDeferredValue(ready ? head : null);
  const around = readyAt === null ? [] : Array.from({ length: READY * 2 + 1 }, (_, i) => readyAt - READY + i);
  const base = turns[0]?.base ?? current;
  const sheets = [...new Set([...turns.map((t) => t.a), ...around])]
    .filter((a) => a >= 0 && a < count - 1 && !isCover(a))
    .sort((a, b) => a - b)
    .flatMap((a) => {
      const turn = turns.find((t) => t.a === a);
      if (turn) return [{ a, at: turn.from, depth: a - base }];
      // Turned already, and gone.
      if (a >= Math.min(head, current) && a < Math.max(head, current)) return [];
      return [{ a, at: a >= current ? (0 as const) : (1 as const), depth: a - base }];
    });

  return {
    flip,
    sheets,
    /** Sheets are on the move, or just landed. */
    turning: turns.length > 0,
    /** The first and last sheets in the air. */
    air: air.length > 0 ? { low: Math.min(...air.map((t) => t.a)), high: Math.max(...air.map((t) => t.a)) } : null,
    head,
    turnLayer,
    turnOne,
    next,
    prev,
    seek,
    riffle,
    riffleLayer,
    canNext,
    canPrev,
    handlers,
  };
}
