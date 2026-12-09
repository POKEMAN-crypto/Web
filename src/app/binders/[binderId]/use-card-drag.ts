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

export function samePocket(a: DropTarget, b: DropTarget): boolean {
  if (a === b) return true;
  return typeof a === "object" && typeof b === "object" && a !== null && b !== null && a.page === b.page && a.slot === b.slot;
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
    el.style.transform = `translate3d(${p.x - p.grabX}px, ${p.y - p.grabY}px, 0) rotate(-4deg) scale(1.06)`;
  }, []);

  /** Ref for the floating card: positioned as soon as it mounts. */
  const floatRef = useCallback(
    (el: HTMLDivElement | null) => {
      floatEl.current = el;
      if (el) placeFloat();
    },
    [placeFloat],
  );

  useEffect(() => () => stop.current?.(), []);

  const onPocketPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, pocket: PocketRef, filled: FilledSlot) => {
      if (stateRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      stop.current?.();

      const source = e.currentTarget;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      pointer.current = { ...pointer.current, x: startX, y: startY };
      let dragging = false;
      let edge: { direction: "next" | "prev"; timer: ReturnType<typeof setTimeout> } | null = null;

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

      const begin = () => {
        dragging = true;
        const face = source.querySelector<HTMLElement>("[data-card-face]") ?? source;
        const rect = face.getBoundingClientRect();
        pointer.current = { x: pointer.current.x, y: pointer.current.y, grabX: startX - rect.left, grabY: startY - rect.top };
        setState({ from: pocket, filled, over: pocket, width: rect.width });
        if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
      };
      const holdTimer = setTimeout(begin, HOLD_MS[e.pointerType] ?? 300);

      const swallowClick = (ce: MouseEvent) => {
        ce.preventDefault();
        ce.stopPropagation();
      };

      const finish = (drop: boolean) => {
        clearTimeout(holdTimer);
        if (edge) clearTimeout(edge.timer);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("keydown", onKey, true);
        document.removeEventListener("touchmove", blockScroll);
        stop.current = null;

        const lifted = stateRef.current;
        if (dragging) {
          // Releasing is followed by a click on whatever is underneath; swallow it.
          window.addEventListener("click", swallowClick, { capture: true, once: true });
          setTimeout(() => window.removeEventListener("click", swallowClick, { capture: true }), 0);
          setState(null);
        }
        dragging = false;
        if (!drop || !lifted) return;
        const target = targetAt();
        if (target === "remove") callbacks.current.onRemove(lifted.from, lifted.filled);
        else if (target && !samePocket(target, lifted.from)) callbacks.current.onDrop(lifted.from, target);
      };

      const onMove = (pe: PointerEvent) => {
        if (pe.pointerId !== pointerId) return;
        pointer.current.x = pe.clientX;
        pointer.current.y = pe.clientY;
        if (!dragging) {
          // Moved before the hold completed: a swipe or scroll, not a lift.
          if (Math.hypot(pe.clientX - startX, pe.clientY - startY) > MOVE_TOLERANCE_PX) finish(false);
          return;
        }
        placeFloat();
        const lifted = stateRef.current;
        const over = targetAt();
        if (lifted && !samePocket(over, lifted.over)) setState({ ...lifted, over });
        updateEdge();
      };
      const onUp = (pe: PointerEvent) => {
        if (pe.pointerId === pointerId) finish(dragging);
      };
      const onCancel = (pe: PointerEvent) => {
        if (pe.pointerId === pointerId) finish(false);
      };
      const onKey = (ke: KeyboardEvent) => {
        if (ke.key === "Escape" && dragging) {
          ke.preventDefault();
          ke.stopPropagation();
          finish(false);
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
      stop.current = () => finish(false);
    },
    [placeFloat, setState],
  );

  const isDragging = useCallback(() => stateRef.current !== null, []);
  const api = useMemo<CardDragApi>(() => ({ state, onPocketPointerDown }), [state, onPocketPointerDown]);

  return { api, floatRef, isDragging };
}
