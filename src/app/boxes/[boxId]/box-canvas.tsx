"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { SlotCard } from "@/lib/binders/queries";
import { moveItem, splitRows, type BoxItem } from "@/lib/boxes/model";
import { cardImageUrl } from "@/lib/catalogue/constants";
import { RowButtons } from "./row-buttons";
import { besideRow, cardAt, dividerAt, drawHeld, drawScene, fitCamera, hash01, indexAt, itemZ, liftedRect, nearestPlace, pointToPlace, rowSpots, type Camera, type Held, type ItemMotion } from "./scene";

interface BoxCanvasProps {
  name: string;
  color: string;
  rowCount: number;
  items: BoxItem[];
  cards: Record<string, SlotCard>;
  /** The row to look at closely, or null for the whole box. */
  focus: number | null;
  onFocus: (row: number | null) => void;
  activeId: string | null;
  onActive: (id: string | null) => void;
  /** A card was pulled out to look at. */
  onInspect: (id: string) => void;
  onDivider: (id: string) => void;
  /** A card or divider was carried in front of `before`, or to the back of the row (null). */
  onMove: (id: string, row: number, before: string | null) => void;
}

interface Drag {
  id: string;
  row: number;
  before: string | null;
}

/** Something is being carried: the row it would go in, and whether the view is still close up. */
interface Carry {
  row: number;
  close: boolean;
}

interface Press {
  x: number;
  y: number;
  /** What could be picked up: the divider or card under the press. */
  divider: string | null;
  card: string | null;
  /** The card that was already lifted, and whether the press is on its picture. */
  wasActive: string | null;
  onPicture: boolean;
  moved: boolean;
  hold: ReturnType<typeof setTimeout> | null;
}

/** Movement in pixels before a press counts as a drag. */
const SLOP = 7;
/** How long a press rests on a card or divider before picking it up (moving a pressed mouse does so at once). */
const HOLD_MS = 320;
/** How far out of its row a card put down starts sinking in. */
const LAND_AT = 0.6;
const LOADING_AT_ONCE = 8;
const MAX_WAITING = 80;

/**
 * The box itself, whole or close up on one row. Running the mouse (or, close
 * up, a finger) along a row lifts the card underneath; clicking pulls it out.
 * Close up the mouse wheel goes card by card. Holding a card, or a
 * divider's tab, picks it up to carry it anywhere in the box. Arrow keys and Enter do the same. Drawing happens outside React, only
 * while something moves.
 */
export function BoxCanvas(props: BoxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const rows = useMemo(() => splitRows(props.items, props.rowCount), [props.items, props.rowCount]);

  // The canvas's size, to line the row buttons up with the rows.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const spots = useMemo(() => (size ? rowSpots(fitCamera(size.w, size.h, props.rowCount, null), props.rowCount) : []), [size, props.rowCount]);

  const press = useRef<Press | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine(canvas, setCarry);
    engineRef.current = engine;
    const resizer = new ResizeObserver(() => setSize({ w: canvas.clientWidth, h: canvas.clientHeight }));
    resizer.observe(canvas);
    // React's own wheel listeners can't stop the page from scrolling.
    const onWheel = (e: WheelEvent) => engine.wheel(e);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    // A finger carrying something mustn't scroll the page.
    const onTouchMove = (e: TouchEvent) => {
      if (engine.drag && e.cancelable) e.preventDefault();
    };
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      resizer.disconnect();
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("touchmove", onTouchMove);
      if (press.current?.hold) clearTimeout(press.current.hold);
      engine.stop();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.update(props);
  });

  // --- pointer ---------------------------------------------------------------
  function at(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function lift(x: number, y: number) {
    const engine = engineRef.current;
    if (!engine) return;
    const hit = cardAt(engine.cam, rows, x, y, props.focus);
    props.onActive(hit ? rows[hit.row][hit.index].id : null);
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const engine = engineRef.current;
    if (!engine || e.button !== 0) return;
    const { x, y } = at(e);
    const touch = e.pointerType !== "mouse";
    // With the whole box in view, a finger scrolls the page and a tap picks a row.
    const scrolls = touch && props.focus === null;
    if (!scrolls) e.currentTarget.setPointerCapture(e.pointerId);
    // The lifted card's picture covers whatever is behind it.
    const onPicture = touch && !scrolls && engine.onLifted(x, y);
    const tab = onPicture ? null : dividerAt(engine.cam, rows, x, y, props.focus);
    const divider = tab ? rows[tab.row][tab.index].id : null;
    const hit = divider ? null : cardAt(engine.cam, rows, x, y, props.focus);
    const under = hit ? rows[hit.row][hit.index].id : null;
    const card = divider ? null : onPicture || (!touch && engine.wheelHeld(x, y)) ? props.activeId : under;
    const p: Press = { x, y, divider, card, wasActive: props.activeId, onPicture, moved: false, hold: null };
    press.current = p;
    if (touch && !scrolls && !divider && !onPicture) lift(x, y);
    const id = divider ?? card;
    if (id) {
      p.hold = setTimeout(() => {
        engine.startDrag(id, x, y, touch);
        // A nudge that it's in hand, where phones allow it.
        if (touch) navigator.vibrate?.(12);
      }, HOLD_MS);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const engine = engineRef.current;
    if (!engine) return;
    const { x, y } = at(e);
    const p = press.current;
    if (p && !p.moved && Math.hypot(x - p.x, y - p.y) > SLOP) {
      p.moved = true;
      if (p.hold) clearTimeout(p.hold);
      const id = p.divider ?? p.card;
      if (id && e.pointerType === "mouse" && !engine.drag) engine.startDrag(id, x, y, false);
    }
    if (engine.drag) {
      engine.dragTo(x, y);
      return;
    }
    if ((p?.divider || p?.onPicture) && !p.moved) return;
    if (e.pointerType !== "mouse" && props.focus === null) return;
    // After the wheel, the mouse has to really move before it takes over.
    if (e.pointerType === "mouse" && engine.wheelHeld(x, y)) return;
    const tab = p ? null : dividerAt(engine.cam, rows, x, y, props.focus);
    engine.hoverDivider(tab ? rows[tab.row][tab.index].id : null);
    e.currentTarget.style.cursor = tab ? "grab" : "";
    if (tab) props.onActive(null);
    else if (p || e.pointerType === "mouse") lift(x, y);
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const engine = engineRef.current;
    const p = press.current;
    press.current = null;
    if (!engine || !p) return;
    if (p.hold) clearTimeout(p.hold);
    const drag = engine.endDrag(p.moved);
    if (drag) {
      // Back where it started: nothing to do.
      const items = rows[drag.row];
      const i = items.findIndex((item) => item.id === drag.id);
      const unmoved = i >= 0 && (items[i + 1]?.id ?? null) === drag.before;
      if (p.moved && !unmoved) props.onMove(drag.id, drag.row, drag.before);
      else if (!p.moved) {
        if (p.divider) props.onDivider(drag.id);
        else if (e.pointerType === "mouse") props.onInspect(drag.id);
        else if (props.focus !== null) props.onActive(drag.id);
      }
      return;
    }
    if (p.moved) return;
    if (p.divider && (props.focus !== null || e.pointerType === "mouse")) {
      props.onDivider(p.divider);
      return;
    }
    const { x, y } = at(e);
    if (e.pointerType !== "mouse" && props.focus === null) {
      const place = pointToPlace(engine.cam, rows.length, x, y, null);
      if (place) props.onFocus(place.row);
      return;
    }
    if (p.onPicture && p.wasActive) {
      props.onInspect(p.wasActive);
      return;
    }
    const hit = cardAt(engine.cam, rows, x, y, props.focus);
    const id = engine.wheelHeld(x, y) ? props.activeId : hit ? rows[hit.row][hit.index].id : null;
    // A first tap lifts a card; a click, or a tap on the lifted card, pulls it out.
    if (id && (e.pointerType === "mouse" || id === p.wasActive)) props.onInspect(id);
  }

  function onPointerCancel() {
    if (press.current?.hold) clearTimeout(press.current.hold);
    press.current = null;
    engineRef.current?.endDrag(false);
  }

  // --- keyboard --------------------------------------------------------------
  function onKeyDown(e: KeyboardEvent<HTMLCanvasElement>) {
    // In the middle of carrying something, Escape puts it back.
    if (engineRef.current?.drag) {
      if (e.key === "Escape") {
        press.current = null;
        engineRef.current.endDrag(false);
      }
      e.preventDefault();
      return;
    }
    const row = props.focus ?? Math.max(0, rows.findIndex((r) => r.some((i) => i.id === props.activeId)));
    const cardsIn = (r: number) => rows[r].filter((i) => i.kind === "card");
    const index = cardsIn(row).findIndex((i) => i.id === props.activeId);
    const go = (r: number, i: number) => {
      const list = cardsIn(r);
      if (list.length) props.onActive(list[Math.min(list.length - 1, Math.max(0, i))].id);
    };
    const sideways = (step: number) => {
      if (props.focus !== null) {
        if (rows[props.focus + step]) props.onFocus(props.focus + step);
        return;
      }
      for (let r = row + step; r >= 0 && r < rows.length; r += step) {
        if (cardsIn(r).length) return go(r, Math.max(0, index));
      }
    };
    if (e.key === "ArrowUp") go(row, index + 1);
    else if (e.key === "ArrowDown") go(row, index < 0 ? 0 : index - 1);
    else if (e.key === "PageUp") go(row, index + 10);
    else if (e.key === "PageDown") go(row, index - 10);
    else if (e.key === "Home") go(row, 0);
    else if (e.key === "End") go(row, Number.MAX_SAFE_INTEGER);
    else if (e.key === "ArrowLeft") sideways(-1);
    else if (e.key === "ArrowRight") sideways(1);
    else if (e.key === "Enter" || e.key === " ") {
      if (props.activeId) props.onInspect(props.activeId);
    } else if (e.key === "Escape") {
      if (props.activeId) props.onActive(null);
      else props.onFocus(null);
    }
    else return;
    e.preventDefault();
  }

  const close = props.focus !== null;
  // The button that was pressed goes away, so the box itself takes over.
  function look(row: number | null) {
    props.onFocus(row);
    canvasRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className="relative">
    <canvas
      ref={canvasRef}
      tabIndex={0}
      role="application"
      aria-label={`Bulk box ${props.name}. Up and down arrows go through the cards in a row, left and right change rows, Enter looks at the lifted card.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={(e) => {
        engineRef.current?.hoverDivider(null);
        if (e.pointerType === "mouse" && !press.current) props.onActive(null);
      }}
      onKeyDown={onKeyDown}
      // Holding something must not open the phone's long-press menu.
      onContextMenu={(e) => {
        if (press.current) e.preventDefault();
      }}
      className={`block w-full select-none rounded-2xl [-webkit-touch-callout:none] ${
        close ? "h-[74dvh] max-h-[1000px] min-h-[440px] touch-none sm:h-[calc(100dvh-10rem)]" : "h-[58dvh] max-h-[860px] min-h-[400px] touch-pan-y sm:h-[70dvh]"
      }`}
    />
      <div inert={carry !== null} className={`transition-opacity duration-200 ${carry ? "opacity-0" : ""}`}>
        <RowButtons rows={rows} focus={props.focus} spots={spots} onFocus={look} />
      </div>
      <p
        role="status"
        className={`pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[92%] rounded-full bg-black/75 px-4 py-2 text-center text-sm font-medium text-white transition-opacity duration-200 ${carry ? "" : "opacity-0"}`}
      >
        {carry && (carry.close && rows.length > 1 ? "Carry it off to the side to reach the other rows" : `Let go to put it in row ${carry.row + 1}`)}
      </p>
    </div>
  );
}

/** Draws the box and keeps its animation, pictures and drag. */
class Engine {
  cam: Camera = fitCamera(100, 100, 1, null);
  drag: Drag | null = null;

  /** Carrying has left the row in view, so the whole box is shown for now. */
  private wide = false;
  /** The carried card, also while it glides into place after letting go. */
  private held: (Held & { id: string; touch: boolean; landing: boolean }) | null = null;
  private pointer = { x: 0, y: 0 };
  private told: Carry | null = null;
  private props: BoxCanvasProps | null = null;
  private rows: BoxItem[][] = [];
  private motion = new Map<string, ItemMotion>();
  private width = 0;
  private height = 0;
  private hoverId: string | null = null;
  private frame = 0;
  private lastTime = 0;
  private settled = false;
  private stopped = false;
  private ctx: CanvasRenderingContext2D | null;
  private grain: CanvasPattern | null = null;
  private font: string;
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private resizer: ResizeObserver;
  /** 0 shows the whole box, 1 just the row in view. */
  private closeUp = 0;
  private closeRow: number | null = null;
  private opened = false;
  private resting = false;
  private restTimer: ReturnType<typeof setTimeout> | null = null;
  private wheelSpot: { x: number; y: number } | null = null;
  private wheelTravel = 0;
  private images = new Map<string, HTMLImageElement | "waiting" | "loading" | "failed">();
  private waiting: string[] = [];
  private loading = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private onCarry: (carry: Carry | null) => void,
  ) {
    this.ctx = canvas.getContext("2d");
    this.font = getComputedStyle(document.body).fontFamily || "sans-serif";
    this.grain = this.makeGrain();
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    if (this.restTimer) clearTimeout(this.restTimer);
    this.resizer.disconnect();
    for (const img of this.images.values()) if (img instanceof HTMLImageElement) img.onload = img.onerror = null;
  }

  update(props: BoxCanvasProps) {
    const before = this.props;
    this.props = props;
    if (before === null && this.width > 0) this.cam = fitCamera(this.width, this.height, props.rowCount, props.focus);
    if (before?.activeId !== props.activeId) {
      // Resting on a card earns it a sharp picture.
      this.resting = false;
      if (this.restTimer) clearTimeout(this.restTimer);
      if (props.activeId) {
        this.restTimer = setTimeout(() => {
          this.resting = true;
          this.wake();
        }, 160);
      }
    }
    if (before?.items !== props.items || before.rowCount !== props.rowCount) {
      this.arrange();
      const known = new Set(props.items.map((i) => i.id));
      for (const id of this.motion.keys()) if (!known.has(id)) this.motion.delete(id);
    }
    this.wake();
  }

  hoverDivider(id: string | null) {
    if (this.hoverId === id) return;
    this.hoverId = id;
    this.wake();
  }

  /** The row in view; carrying something out of it shows the whole box. */
  private view(): number | null {
    return this.wide ? null : (this.props?.focus ?? null);
  }

  private lifted(id: string, lift: number) {
    const row = this.rows.findIndex((items) => items.some((i) => i.id === id));
    const item = this.rows[row]?.find((i) => i.id === id);
    if (!item) return null;
    const only = this.closeUp > 0.5 ? this.closeRow : null;
    return liftedRect({ cam: this.cam, motion: this.motion, width: this.width, height: this.height, only }, row, item, lift);
  }

  /** Whether a point is on the lifted card's picture. */
  onLifted(x: number, y: number): boolean {
    const id = this.props?.activeId;
    const r = id ? this.lifted(id, Math.min(1, this.motion.get(id)?.lift ?? 0)) : null;
    return r !== null && x >= r.left && x <= r.left + r.w && y >= r.top && y <= r.top + r.h * 0.92;
  }

  startDrag(id: string, x: number, y: number, touch: boolean) {
    const item = this.props?.items.find((i) => i.id === id);
    if (!item || this.drag) return;
    // Picked up again while still gliding into place.
    const again = this.held?.id === id ? this.held : null;
    this.held = null;
    const items = this.rows[item.row];
    if (item.kind === "card") {
      const r = this.lifted(id, Math.min(1, this.motion.get(id)?.lift ?? 0));
      if (!r) return;
      this.held = again ? { ...again, touch, landing: false } : { id, x: r.left + r.w / 2, y: r.top + r.h / 2, w: r.w, tilt: 0, touch, landing: false };
    }
    this.drag = { id, row: item.row, before: items[items.findIndex((i) => i.id === id) + 1]?.id ?? null };
    this.pointer = { x, y };
    this.canvas.style.cursor = "grabbing";
    this.hoverId = null;
    this.props?.onActive(null);
    this.tell();
    this.wake();
  }

  dragTo(x: number, y: number) {
    if (!this.drag || !this.props) return;
    this.pointer = { x, y };
    const focus = this.view();
    if (focus !== null && this.props.rowCount > 1 && this.closeUp > 0.9 && besideRow(this.cam, focus, x, y)) this.wide = true;
    this.aim();
    this.tell();
    this.wake();
  }

  /** Finds the place under the pointer for what's being carried. */
  private aim() {
    const { drag, props } = this;
    if (!drag || !props) return;
    const { x, y } = this.pointer;
    let row: number;
    let before: string | null;
    if (x < -30 || y < -30 || x > this.width + 30 || y > this.height + 30) {
      // Outside the picture: back where it came from.
      const home = props.items.find((i) => i.id === drag.id);
      if (!home) return;
      row = home.row;
      const items = props.items.filter((i) => i.row === row);
      before = items[items.findIndex((i) => i.id === drag.id) + 1]?.id ?? null;
    } else {
      const place = nearestPlace(this.cam, props.rowCount, x, y, this.view());
      row = place.row;
      const others = this.rows[row].filter((i) => i.id !== drag.id);
      // Past the last item means the back of the row.
      const index = place.z > itemZ(others.length, others.length + 1) ? others.length : indexAt(place.z, others.length + 1);
      before = others[index]?.id ?? null;
    }
    if (before === drag.before && row === drag.row) return;
    this.drag = { ...drag, row, before };
    this.arrange();
  }

  /** Lets the page know what's going on, when it changes. */
  private tell() {
    const carry = this.drag ? { row: this.drag.row, close: this.view() !== null } : null;
    if (carry?.row === this.told?.row && carry?.close === this.told?.close) return;
    this.told = carry;
    this.onCarry(carry);
  }

  /** Close up, the wheel goes through the row card by card; past either end the page scrolls as usual. */
  wheel(e: WheelEvent) {
    const props = this.props;
    if (!props || props.focus === null || this.drag || e.ctrlKey || e.deltaY === 0) return;
    const cards = this.rows[props.focus]?.filter((i) => i.kind === "card") ?? [];
    const now = cards.findIndex((i) => i.id === props.activeId);
    if (cards.length === 0 || (now >= 0 && !cards[now + (e.deltaY < 0 ? 1 : -1)])) return;
    e.preventDefault();
    const px = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 30 : e.deltaY;
    if (Math.sign(px) !== Math.sign(this.wheelTravel)) this.wheelTravel = 0;
    this.wheelTravel += px;
    // A notch of a mouse wheel, or a short swipe on a trackpad, is one card.
    if (Math.abs(this.wheelTravel) < 45) return;
    const step = Math.sign(this.wheelTravel);
    this.wheelTravel = 0;
    const rect = this.canvas.getBoundingClientRect();
    this.wheelSpot = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    props.onActive(cards[now < 0 ? 0 : Math.min(cards.length - 1, Math.max(0, now - step))].id);
  }

  /** Whether the mouse is still where the wheel was last turned. */
  wheelHeld(x: number, y: number): boolean {
    if (this.wheelSpot && Math.hypot(x - this.wheelSpot.x, y - this.wheelSpot.y) > 6) this.wheelSpot = null;
    return this.wheelSpot !== null;
  }

  /** Lets go: in the place under the pointer, or (not kept) back where it came from. */
  endDrag(keep: boolean): Drag | null {
    const drag = this.drag;
    this.drag = null;
    this.canvas.style.cursor = "";
    if (drag) {
      if (this.held) this.held.landing = true;
      else this.wide = false;
      this.arrange(keep ? drag : null);
    }
    this.tell();
    this.wake();
    return drag;
  }

  /** Rows as shown: something being carried already stands at its new place. */
  private arrange(moved = this.drag) {
    if (!this.props) return;
    const { items, rowCount } = this.props;
    this.rows = splitRows(moved ? moveItem(items, moved.id, moved.row, moved.before) : items, rowCount);
  }

  private resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Resizing clears the canvas; draw at once so it never blinks.
    if (this.props) this.render();
    this.wake();
  }

  private wake() {
    this.settled = false;
    if (!this.frame && !this.stopped) {
      this.lastTime = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private tick = (time: number) => {
    this.frame = 0;
    if (this.stopped || !this.props || !this.ctx) return;
    const dt = this.lastTime ? Math.min(0.1, (time - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = time;
    this.settled = true;
    this.animate(dt);
    this.render();
    if (!this.settled) this.frame = requestAnimationFrame(this.tick);
  };

  private render() {
    if (!this.props || !this.ctx || this.width === 0) return;
    const { props, ctx } = this;
    const scene = {
      cam: this.cam,
      width: this.width,
      height: this.height,
      color: props.color,
      name: props.name,
      rows: this.rows,
      motion: this.motion,
      activeId: this.drag ? null : props.activeId,
      resting: this.resting,
      hoverDividerId: this.hoverId,
      dragId: this.drag?.id ?? null,
      heldId: this.held?.id ?? null,
      grain: this.grain,
      font: this.font,
      image: (id: string, urgent: boolean, sharp?: boolean) => this.image(id, urgent, sharp),
      cardName: (id: string) => props.cards[id]?.name ?? "",
    };
    const row = this.closeRow !== null && this.closeRow < this.rows.length ? this.closeRow : null;
    ctx.clearRect(0, 0, this.width, this.height);
    if (row === null || this.closeUp < 1) drawScene(ctx, { ...scene, only: null });
    if (row !== null && this.closeUp > 0 && this.closeUp < 1) {
      // Between the two, the rest of the box fades away around the row.
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = this.closeUp;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (row !== null && this.closeUp > 0) drawScene(ctx, { ...scene, only: row });
    const { held } = this;
    const card = held && props.items.find((i) => i.id === held.id);
    if (held && card?.kind === "card") drawHeld(ctx, { ...scene, only: null }, card.cardId, held);
  }

  /** Moves everything a step closer to where it belongs. */
  private animate(dt: number) {
    const props = this.props;
    if (!props) return;
    const quick = this.calm.matches;
    const ease = (from: number, to: number, speed: number, tiny: number) => {
      if (quick || Math.abs(to - from) < tiny) return to;
      this.settled = false;
      return from + (to - from) * (1 - Math.exp(-speed * dt));
    };

    // From row to row, the rest of the box comes back for the trip.
    const focus = this.view();
    if (focus !== null && this.closeUp < 0.02) this.closeRow = focus;
    this.closeUp = ease(this.closeUp, focus !== null && this.closeRow === focus ? 1 : 0, 9, 0.01);

    const goal = fitCamera(this.width, this.height, props.rowCount, focus);
    this.cam = {
      f: ease(this.cam.f, goal.f, 7, 0.5),
      eyeX: ease(this.cam.eyeX, goal.eyeX, 7, 0.2),
      eyeY: ease(this.cam.eyeY, goal.eyeY, 7, 0.2),
      cx: goal.cx,
      horizon: ease(this.cam.horizon, goal.horizon, 7, 0.3),
    };

    // While the camera moves, so does the place under the pointer.
    if (this.drag && !this.settled) {
      this.aim();
      this.tell();
    }

    // What was in the box when it was opened is simply there.
    const fresh = !this.opened;
    this.opened = true;
    for (const items of this.rows) {
      // Cards part around the lifted one, or around the place for a carried one.
      const held = this.held?.id;
      const active = items.findIndex((i) => i.id === (held ?? (this.drag ? null : props.activeId)));
      items.forEach((item, i) => {
        let m = this.motion.get(item.id);
        let z = itemZ(i, items.length);
        if (!m) {
          // New cards are thrown in from above, one after another.
          m = { z, lift: 0, drop: fresh || quick ? 0 : 90 + hash01(item.id) * 160 };
          this.motion.set(item.id, m);
        }
        let lift = 0;
        if (active >= 0) {
          const d = i - active;
          if (d === 0) lift = 1;
          // The ones in front make room; the ones behind come up a little with it.
          else if (d < 0 && d > -10) z -= 5 * Math.exp(d / 3);
          else if (d > 0 && d < 4 && !held && item.kind === "card") lift = 0.16 * Math.exp(-d / 1.6);
        }
        if (item.id === this.drag?.id || item.id === held) lift = 0.22;
        m.z = ease(m.z, z, 16, 0.05);
        m.lift = ease(m.lift, lift, 18, 0.004);
        m.drop = ease(m.drop, 0, 6, 0.3);
      });
    }
    this.animateHeld(ease);
  }

  private animateHeld(ease: (from: number, to: number, speed: number, tiny: number) => number) {
    const { held } = this;
    if (!held) return;
    let goal: Held;
    if (held.landing) {
      // Over its place, from where it sinks in.
      const r = this.lifted(held.id, LAND_AT);
      const m = this.motion.get(held.id);
      const near = r && Math.hypot(held.x - r.left - r.w / 2, held.y - r.top - r.h / 2) < 14 && Math.abs(held.w - r.w) < 20;
      if (!r || !m || near) {
        if (m) m.lift = LAND_AT;
        this.held = null;
        this.wide = false;
        this.settled = false;
        return;
      }
      goal = { x: r.left + r.w / 2, y: r.top + r.h / 2, w: r.w, tilt: 0 };
    } else {
      const w = Math.min(150, this.width * 0.3);
      const h = w * 1.4;
      const { x, y } = this.pointer;
      // Above the pointer, so it doesn't cover where it's going (nor the finger it).
      const cy = Math.max(h * 0.05, y - h * (held.touch ? 0.66 : 0.5));
      // Swings behind as it's carried along.
      goal = { x, y: cy, w, tilt: this.calm.matches ? 0 : Math.max(-0.22, Math.min(0.22, (x - held.x) * 0.005)) };
    }
    const speed = held.landing ? 15 : 22;
    held.x = ease(held.x, goal.x, speed, 0.3);
    held.y = ease(held.y, goal.y, speed, 0.3);
    held.w = ease(held.w, goal.w, 13, 0.3);
    held.tilt = ease(held.tilt, goal.tilt, 12, 0.002);
  }

  // --- pictures ----------------------------------------------------------------

  private image(cardId: string, urgent: boolean, sharp = false): HTMLImageElement | null {
    const card = this.props?.cards[cardId];
    if (!card) return null;
    const low = cardImageUrl(card.image_url, card.image_source, "low", card.image_hd_url);
    if (sharp) {
      const high = cardImageUrl(card.image_url, card.image_source, "high", card.image_hd_url);
      const img = high && high !== low ? this.picture(high, true) : null;
      if (img) return img;
    }
    return low ? this.picture(low, urgent) : null;
  }

  private picture(url: string, urgent: boolean): HTMLImageElement | null {
    const known = this.images.get(url);
    if (known instanceof HTMLImageElement) return known;
    if (known === "failed" || known === "loading") return null;
    if (known === "waiting") {
      // Cards being looked at go to the front of the line.
      if (urgent && this.waiting[0] !== url) this.waiting = [url, ...this.waiting.filter((u) => u !== url)];
      return null;
    }
    this.images.set(url, "waiting");
    if (urgent) this.waiting.unshift(url);
    else this.waiting.push(url);
    // Running past hundreds of cards must not queue hundreds of pictures.
    while (this.waiting.length > MAX_WAITING) {
      const dropped = this.waiting.pop();
      if (dropped) this.images.delete(dropped);
    }
    this.loadNext();
    return null;
  }

  private loadNext() {
    while (this.loading < LOADING_AT_ONCE) {
      const url = this.waiting.shift();
      if (!url) return;
      this.loading++;
      this.images.set(url, "loading");
      const img = new Image();
      img.decoding = "async";
      const done = (result: HTMLImageElement | "failed") => {
        this.loading--;
        this.images.set(url, result);
        if (this.stopped) return;
        this.loadNext();
        this.wake();
      };
      img.onload = () => done(img);
      img.onerror = () => done("failed");
      img.src = url;
    }
  }

  /** Faint paper fibres for the cardboard. */
  private makeGrain(): CanvasPattern | null {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 96;
    const t = tile.getContext("2d");
    if (!t || !this.ctx) return null;
    for (let i = 0; i < 420; i++) {
      const a = hash01(`a${i}`);
      const b = hash01(`b${i}`);
      const c = hash01(`c${i}`);
      t.fillStyle = c > 0.5 ? `rgba(0,0,0,${0.03 + c * 0.05})` : `rgba(255,255,255,${0.04 + c * 0.1})`;
      t.fillRect(a * 96, b * 96, 1 + c * 5, 0.8);
    }
    return this.ctx.createPattern(tile, "repeat");
  }
}
