"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { FilledSlot } from "@/lib/binders/queries";
import type { PocketRef } from "./slot-editor";

/** Where a dragged card would land: a pocket, outside the binder (remove), or nowhere useful. */
export type DropTarget = PocketRef | "remove" | null;

export interface CardDragState {
  from: PocketRef;
  filled: FilledSlot;
  over: DropTarget;
  /** Width of the card when it was lifted, so the floating copy matches it. */
  width: number;
  /** Where on the card it was grabbed (px): the card pivots around this point. */
  grabX: number;
  grabY: number;
  /** Set once released, while the card glides into place or falls away. */
  settling: "place" | "remove" | null;
}

interface CardDragApi {
  state: CardDragState | null;
  onPocketPointerDown: (e: ReactPointerEvent<HTMLElement>, pocket: PocketRef, filled: FilledSlot) => void;
}

export const CardDragContext = createContext<CardDragApi | null>(null);

export function useCardDragContext(): CardDragApi {
  const api = useContext(CardDragContext);
  if (!api) throw new Error("useCardDragContext must be used inside CardDragContext");
  return api;
}

// Hold this long without moving to lift a card. Shorter for a mouse; a finger
// needs longer so a swipe to turn the page isn't mistaken for a hold.
const HOLD_MS: Record<string, number> = { mouse: 220, pen: 300, touch: 380 };
const MOVE_TOLERANCE_PX = 8;
// Holding a card at the binder's left or right edge turns the page.
const EDGE_PX = 44;
const EDGE_DELAY_MS = 650;
const EDGE_REPEAT_MS = 900;
// Carry swing: degrees per px/ms of sideways speed, the limit, and how quickly it follows.
const SWING_PER_SPEED = 14;
const SWING_MAX_DEG = 14;
const SWING_FOLLOW = 0.16;
const SETTLE_MS = 210;
const SETTLE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function samePocket(a: DropTarget, b: DropTarget): boolean {
  if (a === b) return true;
  return typeof a === "object" && typeof b === "object" && a !== null && b !== null && a.page === b.page && a.slot === b.slot;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The card-shaped box of a pocket (its card, or the empty outline), on whichever book is showing. */
function pocketFace(pocket: PocketRef): DOMRect | null {
  const el = [...document.querySelectorAll<HTMLElement>(`[data-pocket][data-page="${pocket.page}"][data-slot="${pocket.slot}"]`)].find(
    (p) => p.offsetParent !== null,
  );
  return (el?.querySelector<HTMLElement>("[data-card-face]") ?? el)?.getBoundingClientRect() ?? null;
}

interface CardDragOptions {
  onDrop: (from: PocketRef, to: PocketRef) => void;
  onRemove: (from: PocketRef, filled: FilledSlot) => void;
  onEdge: (direction: "next" | "prev") => void;
}

/**
 * Hold-to-lift drag and drop for binder cards. Listens on window (not pointer
 * capture) so it can tell what is under the pointer anywhere on the page, and
 * moves the floating card by writing its transform directly, without
 * re-rendering React on every pointer move.
 */
export function useCardDrag({ onDrop, onRemove, onEdge }: CardDragOptions) {
  const [state, setStateValue] = useState<CardDragState | null>(null);
  const stateRef = useRef<CardDragState | null>(null);
  const floatEl = useRef<HTMLDivElement | null>(null);
  const swingEl = useRef<HTMLDivElement | null>(null);
  const pointer = useRef({ x: 0, y: 0, grabX: 0, grabY: 0 });
  const stop = useRef<(() => void) | null>(null);
  const callbacks = useRef({ onDrop, onRemove, onEdge });
  useEffect(() => {
    callbacks.current = { onDrop, onRemove, onEdge };
  }, [onDrop, onRemove, onEdge]);

  const setState = useCallback((value: CardDragState | null) => {
    stateRef.current = value;
    setStateValue(value);
  }, []);

  const placeFloat = useCallback(() => {
    const el = floatEl.current;
    if (!el) return;
    const p = pointer.current;
    el.style.transform = `translate3d(${p.x - p.grabX}px, ${p.y - p.grabY}px, 0)`;
  }, []);

  /** Ref for the floating card: positioned as soon as it mounts. */
  const floatRef = useCallback(
    (el: HTMLDivElement | null) => {
      floatEl.current = el;
      if (el) placeFloat();
    },
    [placeFloat],
  );
  const swingRef = useCallback((el: HTMLDivElement | null) => {
    swingEl.current = el;
  }, []);

  useEffect(() => () => stop.current?.(), []);

  const onPocketPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, pocket: PocketRef, filled: FilledSlot) => {
      if (stateRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      stop.current?.();

      const source = e.currentTarget;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const holdMs = HOLD_MS[e.pointerType] ?? 300;
      const calm = reducedMotion();
      pointer.current = { ...pointer.current, x: startX, y: startY };
      let dragging = false;
      let swingFrame = 0;
      let edge: { direction: "next" | "prev"; timer: ReturnType<typeof setTimeout> } | null = null;

      // While held, the card sinks a little into the pocket, so the hold is felt before the lift.
      if (!calm) {
        source.style.transition = `transform ${holdMs}ms ease-out`;
        source.style.transform = "scale(0.96)";
      }
      const releaseSource = () => {
        source.style.removeProperty("transition");
        source.style.removeProperty("transform");
      };

      const targetAt = (): DropTarget => {
        const { x, y } = pointer.current;
        const el = document.elementFromPoint(x, y);
        const pocketEl = el?.closest<HTMLElement>("[data-pocket]");
        if (pocketEl) return { page: Number(pocketEl.dataset.page), slot: Number(pocketEl.dataset.slot) };
        return el?.closest("[data-binder-area]") ? null : "remove";
      };

      const updateEdge = () => {
        const { x, y } = pointer.current;
        const area = [...document.querySelectorAll<HTMLElement>("[data-binder-area]")].find((a) => a.offsetParent !== null);
        let direction: "next" | "prev" | null = null;
        if (area) {
          const r = area.getBoundingClientRect();
          if (y >= r.top && y <= r.bottom) {
            if (x >= r.left && x < r.left + EDGE_PX) direction = "prev";
            else if (x <= r.right && x > r.right - EDGE_PX) direction = "next";
          }
        }
        if (direction === (edge?.direction ?? null)) return;
        if (edge) clearTimeout(edge.timer);
        edge = null;
        if (direction) {
          const dir = direction;
          const fire = () => {
            callbacks.current.onEdge(dir);
            edge = { direction: dir, timer: setTimeout(fire, EDGE_REPEAT_MS) };
          };
          edge = { direction: dir, timer: setTimeout(fire, EDGE_DELAY_MS) };
        }
      };

      // The carried card swings with sideways speed, like a card held by one point.
      const startSwing = () => {
        let lastX = pointer.current.x;
        let lastT = performance.now();
        let angle = 0;
        const tick = (now: number) => {
          const dt = Math.max(now - lastT, 1);
          const speed = (pointer.current.x - lastX) / dt;
          lastX = pointer.current.x;
          lastT = now;
          const goal = Math.max(-SWING_MAX_DEG, Math.min(SWING_MAX_DEG, speed * SWING_PER_SPEED));
          angle += (goal - angle) * SWING_FOLLOW;
          if (swingEl.current) swingEl.current.style.transform = `rotate(${angle.toFixed(2)}deg)`;
          swingFrame = requestAnimationFrame(tick);
        };
        swingFrame = requestAnimationFrame(tick);
      };

      const begin = () => {
        dragging = true;
        releaseSource();
        const face = source.querySelector<HTMLElement>("[data-card-face]") ?? source;
        const rect = face.getBoundingClientRect();
        // Grab point relative to the card's unscaled size (the pocket was pressed down slightly).
        const ratio = face.offsetWidth / rect.width || 1;
        const grabX = (startX - rect.left) * ratio;
        const grabY = (startY - rect.top) * ratio;
        pointer.current = { x: pointer.current.x, y: pointer.current.y, grabX, grabY };
        setState({ from: pocket, filled, over: pocket, width: face.offsetWidth, grabX, grabY, settling: null });
        if (!calm) startSwing();
        if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
      };
      const holdTimer = setTimeout(begin, holdMs);

      const swallowClick = (ce: MouseEvent) => {
        ce.preventDefault();
        ce.stopPropagation();
      };

      /** Glides the floating card onto a pocket, or lets it fall away, then runs `done`. */
      const settle = (lifted: CardDragState, kind: "place" | "remove", to: PocketRef, done: () => void) => {
        const float = floatEl.current;
        const swing = swingEl.current;
        const card = float?.querySelector<HTMLElement>("[data-float-card]");
        const rect = kind === "place" ? pocketFace(to) : null;
        if (calm || !float || !swing || !card || (kind === "place" && !rect)) {
          setState(null);
          done();
          return;
        }
        setState({ ...lifted, over: null, settling: kind });
        const options: KeyframeAnimationOptions = { duration: SETTLE_MS, easing: SETTLE_EASE, fill: "forwards" };
        const cardNow = getComputedStyle(card);
        const runs =
          kind === "place" && rect
            ? [
                float.animate(
                  [
                    { transform: getComputedStyle(float).transform },
                    { transform: `translate3d(${rect.left}px, ${rect.top}px, 0) scale(${rect.width / lifted.width})` },
                  ],
                  options,
                ),
                swing.animate([{ transform: getComputedStyle(swing).transform }, { transform: "none" }], options),
                card.animate(
                  [
                    { transform: cardNow.transform, boxShadow: cardNow.boxShadow },
                    { transform: "none", boxShadow: "0 1px 2px rgb(0 0 0 / 0.3)" },
                  ],
                  options,
                ),
              ]
            : [
                card.animate(
                  [
                    { transform: cardNow.transform, opacity: 1 },
                    { transform: "translateY(60px) scale(0.55) rotate(-14deg)", opacity: 0 },
                  ],
                  options,
                ),
              ];
        // Animations pause in a background tab; the timer makes sure the move still lands.
        let landed = false;
        const land = () => {
          if (landed) return;
          landed = true;
          clearTimeout(fallback);
          setState(null);
          done();
        };
        const fallback = setTimeout(land, SETTLE_MS + 150);
        void Promise.all(runs.map((a) => a.finished)).then(land, land);
      };

      const finish = (mode: "drop" | "cancel" | "abort") => {
        clearTimeout(holdTimer);
        cancelAnimationFrame(swingFrame);
        if (edge) clearTimeout(edge.timer);
        releaseSource();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("keydown", onKey, true);
        document.removeEventListener("touchmove", blockScroll);
        stop.current = null;

        const lifted = stateRef.current;
        const wasDragging = dragging;
        dragging = false;
        if (!wasDragging || !lifted) return;
        // Releasing is followed by a click on whatever is underneath; swallow it.
        window.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallowClick, { capture: true }), 0);

        if (mode === "abort") {
          setState(null);
          return;
        }
        const target = mode === "drop" ? targetAt() : null;
        if (target === "remove") {
          settle(lifted, "remove", lifted.from, () => callbacks.current.onRemove(lifted.from, lifted.filled));
        } else if (target && !samePocket(target, lifted.from)) {
          settle(lifted, "place", target, () => callbacks.current.onDrop(lifted.from, target));
        } else {
          // Dropped on the binder but not on a pocket, or cancelled: back home.
          settle(lifted, "place", lifted.from, () => undefined);
        }
      };

      const onMove = (pe: PointerEvent) => {
        if (pe.pointerId !== pointerId) return;
        pointer.current.x = pe.clientX;
        pointer.current.y = pe.clientY;
        if (!dragging) {
          // Moved before the hold completed: a swipe or scroll, not a lift.
          if (Math.hypot(pe.clientX - startX, pe.clientY - startY) > MOVE_TOLERANCE_PX) finish("abort");
          return;
        }
        placeFloat();
        const lifted = stateRef.current;
        const over = targetAt();
        if (lifted && !samePocket(over, lifted.over)) setState({ ...lifted, over });
        updateEdge();
      };
      const onUp = (pe: PointerEvent) => {
        if (pe.pointerId === pointerId) finish(dragging ? "drop" : "abort");
      };
      const onCancel = (pe: PointerEvent) => {
        if (pe.pointerId === pointerId) finish("cancel");
      };
      const onKey = (ke: KeyboardEvent) => {
        if (ke.key === "Escape" && dragging) {
          ke.preventDefault();
          ke.stopPropagation();
          finish("cancel");
        }
      };
      // While a card is lifted, a finger moving must not scroll the page.
      const blockScroll = (te: TouchEvent) => {
        if (dragging && te.cancelable) te.preventDefault();
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("keydown", onKey, true);
      document.addEventListener("touchmove", blockScroll, { passive: false });
      stop.current = () => finish("abort");
    },
    [placeFloat, setState],
  );

  const isDragging = useCallback(() => stateRef.current !== null, []);
  const api = useMemo<CardDragApi>(() => ({ state, onPocketPointerDown }), [state, onPocketPointerDown]);

  return { api, floatRef, swingRef, isDragging };
}
