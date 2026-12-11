"use client";

import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { SlotCard } from "@/lib/binders/queries";
import { moveItem, splitRows, type BoxItem } from "@/lib/boxes/model";
import { cardImageUrl } from "@/lib/catalogue/constants";
import { cardAt, dividerAt, drawScene, fitCamera, hash01, indexAt, itemZ, pointToPlace, type Camera, type ItemMotion } from "./scene";

interface BoxCanvasProps {
  name: string;
  color: string;
  rowCount: number;
  items: BoxItem[];
  cards: Record<string, SlotCard>;
  /** The row to look at closely, or null for the whole box. */
  focus: number | null;
  activeId: string | null;
  onActive: (id: string | null) => void;
  /** A card was pulled out to look at. */
  onInspect: (id: string) => void;
  onDivider: (id: string) => void;
  /** A divider was dragged in front of `before`, or to the back of the row (null). */
  onMoveDivider: (id: string, row: number, before: string | null) => void;
}

interface Drag {
  id: string;
  row: number;
  before: string | null;
}

/** Movement in pixels before a press counts as a drag. */
const SLOP = 7;
/** How long a finger rests on a divider before picking it up (a mouse picks it up at once). */
const HOLD_MS = 280;
const LOADING_AT_ONCE = 8;
const MAX_WAITING = 80;

/**
 * The box itself. Running the mouse or a finger along a row lifts the card
 * underneath; clicking pulls it out. Dividers can be dragged by their tabs.
 * Arrow keys and Enter do the same. Drawing happens outside React, only
 * while something moves.
 */
export function BoxCanvas(props: BoxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const rows = useMemo(() => splitRows(props.items, props.rowCount), [props.items, props.rowCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine(canvas);
    engineRef.current = engine;
    return () => {
      engine.stop();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.update(props);
  });

  // --- pointer ---------------------------------------------------------------
  const press = useRef<{ x: number; y: number; divider: string | null; wasActive: string | null; moved: boolean; hold: ReturnType<typeof setTimeout> | null } | null>(null);

  function at(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function lift(x: number, y: number) {
    const engine = engineRef.current;
    if (!engine) return;
    const hit = cardAt(engine.cam, rows, x, y);
    props.onActive(hit ? rows[hit.row][hit.index].id : null);
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const engine = engineRef.current;
    if (!engine || e.button !== 0) return;
    const { x, y } = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const tab = dividerAt(engine.cam, rows, x, y);
    const divider = tab ? rows[tab.row][tab.index].id : null;
    press.current = { x, y, divider, wasActive: props.activeId, moved: false, hold: null };
    if (!divider) {
      if (e.pointerType !== "mouse") lift(x, y);
    } else if (e.pointerType !== "mouse") {
      press.current.hold = setTimeout(() => engine.startDrag(divider), HOLD_MS);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const engine = engineRef.current;
    if (!engine) return;
    const { x, y } = at(e);
    const p = press.current;
    if (p && !p.moved && Math.hypot(x - p.x, y - p.y) > SLOP) {
      p.moved = true;
      if (p.divider && e.pointerType === "mouse") engine.startDrag(p.divider);
      if (p.hold) clearTimeout(p.hold);
    }
    if (engine.drag) {
      engine.dragTo(x, y);
      return;
    }
    if (p?.divider && !p.moved) return;
    const tab = p ? null : dividerAt(engine.cam, rows, x, y);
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
    const drag = engine.endDrag();
    if (drag) {
      // Back where it started: nothing to do.
      const items = rows[drag.row];
      const i = items.findIndex((item) => item.id === drag.id);
      const unmoved = i >= 0 && (items[i + 1]?.id ?? null) === drag.before;
      if (p.moved && !unmoved) props.onMoveDivider(drag.id, drag.row, drag.before);
      else if (!p.moved) props.onDivider(drag.id);
      return;
    }
    if (p.moved) return;
    if (p.divider) {
      props.onDivider(p.divider);
      return;
    }
    const { x, y } = at(e);
    const hit = cardAt(engine.cam, rows, x, y);
    const id = hit ? rows[hit.row][hit.index].id : null;
    // A first tap lifts a card; a click, or a tap on the lifted card, pulls it out.
    if (id && (e.pointerType === "mouse" || id === p.wasActive)) props.onInspect(id);
  }

  function onPointerCancel() {
    if (press.current?.hold) clearTimeout(press.current.hold);
    press.current = null;
    engineRef.current?.endDrag();
  }

  // --- keyboard --------------------------------------------------------------
  function onKeyDown(e: KeyboardEvent<HTMLCanvasElement>) {
    const row = Math.max(0, rows.findIndex((r) => r.some((i) => i.id === props.activeId)));
    const cardsIn = (r: number) => rows[r].filter((i) => i.kind === "card");
    const index = cardsIn(row).findIndex((i) => i.id === props.activeId);
    const go = (r: number, i: number) => {
      const list = cardsIn(r);
      if (list.length) props.onActive(list[Math.min(list.length - 1, Math.max(0, i))].id);
    };
    const sideways = (step: number) => {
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
    } else if (e.key === "Escape") props.onActive(null);
    else return;
    e.preventDefault();
  }

  return (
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
      // Holding a divider must not open the phone's long-press menu.
      onContextMenu={(e) => {
        if (press.current) e.preventDefault();
      }}
      className="block h-[56dvh] sm:h-[68dvh] max-h-[820px] min-h-[380px] w-full touch-none select-none rounded-2xl"
    />
  );
}

/** Draws the box and keeps its animation, pictures and drag. */
class Engine {
  cam: Camera = fitCamera(100, 100, 1, null);
  drag: Drag | null = null;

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
  private images = new Map<string, HTMLImageElement | "waiting" | "loading" | "failed">();
  private waiting: string[] = [];
  private loading = 0;

  constructor(private canvas: HTMLCanvasElement) {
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
    this.resizer.disconnect();
    for (const img of this.images.values()) if (img instanceof HTMLImageElement) img.onload = img.onerror = null;
  }

  update(props: BoxCanvasProps) {
    const before = this.props;
    this.props = props;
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

  startDrag(id: string) {
    const item = this.props?.items.find((i) => i.id === id);
    if (!item) return;
    const items = this.rows[item.row];
    this.drag = { id, row: item.row, before: items[items.findIndex((i) => i.id === id) + 1]?.id ?? null };
    this.canvas.style.cursor = "grabbing";
    this.props?.onActive(null);
    this.wake();
  }

  dragTo(x: number, y: number) {
    if (!this.drag || !this.props) return;
    const place = pointToPlace(this.cam, this.props.rowCount, x, Math.max(y, this.cam.horizon + 1));
    if (!place) return;
    const others = this.rows[place.row].filter((i) => i.id !== this.drag?.id);
    // Past the last item means the back of the row.
    const index = place.z > itemZ(others.length, others.length + 1) ? others.length : indexAt(place.z, others.length + 1);
    const before = others[index]?.id ?? null;
    if (before === this.drag.before && place.row === this.drag.row) return;
    this.drag = { ...this.drag, row: place.row, before };
    this.arrange();
    this.wake();
  }

  endDrag(): Drag | null {
    const drag = this.drag;
    this.drag = null;
    this.canvas.style.cursor = "";
    if (drag) this.arrange();
    this.wake();
    return drag;
  }

  /** Rows as shown: a divider being dragged already stands at its new place. */
  private arrange() {
    if (!this.props) return;
    const { items, rowCount } = this.props;
    this.rows = splitRows(this.drag ? moveItem(items, this.drag.id, this.drag.row, this.drag.before) : items, rowCount);
  }

  private resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (this.props) this.cam = fitCamera(this.width, this.height, this.props.rowCount, this.props.focus);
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
    const dt = this.lastTime ? Math.min(0.05, (time - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = time;
    this.settled = true;
    this.animate(dt);
    const cards = this.props.cards;
    drawScene(this.ctx, {
      cam: this.cam,
      width: this.width,
      height: this.height,
      color: this.props.color,
      name: this.props.name,
      rows: this.rows,
      motion: this.motion,
      activeId: this.drag ? null : this.props.activeId,
      hoverDividerId: this.hoverId,
      dragId: this.drag?.id ?? null,
      grain: this.grain,
      font: this.font,
      image: (id, urgent) => this.image(id, urgent),
      cardName: (id) => cards[id]?.name ?? "",
    });
    if (!this.settled) this.frame = requestAnimationFrame(this.tick);
  };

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

    const goal = fitCamera(this.width, this.height, props.rowCount, props.focus);
    this.cam = {
      f: ease(this.cam.f, goal.f, 7, 0.5),
      eyeX: ease(this.cam.eyeX, goal.eyeX, 7, 0.2),
      eyeY: ease(this.cam.eyeY, goal.eyeY, 7, 0.2),
      cx: goal.cx,
      horizon: ease(this.cam.horizon, goal.horizon, 7, 0.3),
    };

    const fresh = this.motion.size === 0;
    for (const items of this.rows) {
      const active = this.drag ? -1 : items.findIndex((i) => i.id === props.activeId);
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
          else if (d > 0 && d < 4 && item.kind === "card") lift = 0.16 * Math.exp(-d / 1.6);
        }
        if (item.id === this.drag?.id) lift = 0.22;
        m.z = ease(m.z, z, 16, 0.05);
        m.lift = ease(m.lift, lift, 18, 0.004);
        m.drop = ease(m.drop, 0, 6, 0.3);
      });
    }
  }

  // --- pictures ----------------------------------------------------------------

  private image(cardId: string, urgent: boolean): HTMLImageElement | null {
    const card = this.props?.cards[cardId];
    const url = card && cardImageUrl(card.image_url, card.image_source, "low", card.image_hd_url);
    if (!url) return null;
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
