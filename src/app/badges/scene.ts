// The Badge Box in motion: opening, picking badges up and turning them over.

import { Medals } from "@/lib/badges/medal";
import type { BadgeSet } from "@/lib/badges/model";
import {
  add,
  basisOf,
  clamp,
  compose,
  dot,
  mix,
  mix3,
  mul,
  multiply,
  multiplyQuat,
  norm,
  perspective,
  rotation,
  slerp,
  smooth,
  sub,
  viewMatrix,
  type Basis,
  type Mat4,
  type Quat,
  type Vec3,
} from "@/lib/webgl/math";
import { ENGRAVED, FLOOR, PRINTED, Renderer, VELVET, WOOD, type Draw, type Material, type Mesh } from "@/lib/webgl/renderer";
import { sheet, type Shape } from "@/lib/webgl/shapes";
import { BADGE_SIZE, BOX_HEIGHT, LID_OPEN, badgeBox, boxCorners, type BoxModel, type BoxPart } from "./models";

export interface SceneBadge {
  id: string;
  set: BadgeSet | null;
  /** Lines engraved on its back. */
  engraving: string[];
}

interface Events {
  /** A badge was picked up, or (null) put back. */
  onInspect: (id: string | null) => void;
  /** Another box was swiped to. */
  onBox: (index: number) => void;
}

/** Places in the box. */
export const PLACES = 12;

const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const FIELD = Math.tan((30 * Math.PI) / 360);

const BRASS: Material = { color: [0.92, 0.62, 0.25], metal: 1, rough: 0.27 };
const WOODEN: Material = { color: [0.085, 0.019, 0.012], metal: 0, rough: 0.45, coat: 1, kind: WOOD };
const VELVETY: Material = { color: [0.21, 0.004, 0.014], metal: 0, rough: 0.95, kind: VELVET };
const TABLE: Material = { color: [0.012, 0.006, 0.008], metal: 0, rough: 0.55, kind: FLOOR };

interface Placed extends SceneBadge {
  /** Which box it lies in, and where there. */
  box: number;
  home: Vec3;
  /** How far it's up to be looked at, 0 to 1. */
  up: number;
  /** How far it's raised under the pointer, 0 to 1. */
  hover: number;
}

type Meshes = Record<keyof BoxPart, Mesh>;

export class BadgeScene {
  private renderer: Renderer;
  private model: BoxModel | null = null;
  private box: Meshes | null = null;
  private lid: Meshes | null = null;
  private plaque: Mesh | null = null;
  private cols = 0;
  private medals: Medals;
  private table: Mesh;
  private plaqueMaterial: Material;
  private engraved: Material;
  private engravedFor: string | null = null;

  private badges: Placed[] = [];
  private list: SceneBadge[] = [];
  private inspecting: string | null = null;
  private hovering: string | null = null;

  private width = 1;
  private height = 1;
  private eye: Vec3 = [0, 10, 10];
  private basis: Basis = basisOf([0, -1, -1]);
  private distance = 20;

  // Full boxes are put aside for new ones: they stand in a row, far enough
  // apart that only one is in view.
  private boxes = 1;
  private current = 0;
  /** The box in the middle; between two while they slide. */
  private slide = 0;
  private apart = 20;
  private swipe: { x: number; from: number; at: number; speed: number; time: number } | null = null;
  private wheeled = 0;
  private target: Vec3 = [0, 0, 0];

  private opened = 0;
  private openAt: number;
  private glow: { at: Vec3; power: number } = { at: [0, 3, 0], power: 0 };
  private pointer: { x: number; y: number } | null = null;
  private lean = 0;
  /** The held badge: turned by the hand, and still spinning. */
  private yaw = 0;
  private pitch = 0;
  private spin = 0;
  private tip = 0;
  private zoom = 1;
  private touched = false;
  private flipTo: number | null = null;

  private press = new Map<number, { x: number; y: number }>();
  private pressed: { x: number; y: number; moved: boolean; pinch: number } | null = null;

  private calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private frame = 0;
  private last = 0;
  private stopped = false;
  private resizer: ResizeObserver;
  private gone = new AbortController();

  /** Throws where WebGL2 is missing. */
  constructor(
    private canvas: HTMLCanvasElement,
    private events: Events,
  ) {
    this.renderer = new Renderer(canvas, [-0.5, 1.15, 0.62], 11);
    this.engraved = { color: [1, 0.72, 0.32], metal: 1, rough: 0.3, kind: ENGRAVED, texture: this.renderer.texture(engraving([])) };
    this.medals = new Medals(this.renderer);
    // Its texture place runs from -1 to 1, so it can fade out toward the edge.
    const table = sheet(44, 44);
    for (let i = 0; i < table.points.length; i += 9) {
      table.points[i + 6] = table.points[i] / 22;
      table.points[i + 7] = table.points[i + 1] / 22;
    }
    this.table = this.renderer.mesh(table);
    this.plaqueMaterial = { color: [0.95, 0.65, 0.27], metal: 1, rough: 0.28, kind: PRINTED, texture: this.renderer.texture(title()) };

    this.openAt = performance.now() + (this.calm ? 0 : 650);
    if (this.calm) this.opened = 1;

    const on = <K extends keyof HTMLElementEventMap>(type: K, listener: (e: HTMLElementEventMap[K]) => void) =>
      canvas.addEventListener(type, listener, { signal: this.gone.signal, passive: false });
    on("pointerdown", (e) => this.onDown(e));
    on("pointermove", (e) => this.onMove(e));
    on("pointerup", (e) => this.onUp(e, true));
    on("pointercancel", (e) => this.onUp(e, false));
    on("pointerleave", () => {
      this.pointer = null;
      this.hover(null);
      this.wake();
    });
    on("wheel", (e) => {
      if (e.ctrlKey) return;
      if (!this.inspecting) {
        // Sideways on a trackpad: the next box.
        if (this.boxes < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault();
        if (Math.abs(e.deltaX) < 12 || e.timeStamp - this.wheeled < 700) return;
        this.wheeled = e.timeStamp;
        this.settle(this.current + Math.sign(e.deltaX));
        return;
      }
      e.preventDefault();
      this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.001), 0.7, 1.7);
      this.wake();
    });
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    this.gone.abort();
    this.renderer.stop();
  }

  /** The badges, PLACES to a box; boxes beyond them are empty. */
  show(list: SceneBadge[], boxes: number) {
    this.list = list;
    this.boxes = Math.max(1, boxes);
    this.current = clamp(this.current, 0, this.boxes - 1);
    this.place();
    this.prepare();
    this.wake();
  }

  /** Slides to another box. */
  turnTo(box: number) {
    const to = clamp(box, 0, this.boxes - 1);
    if (to === this.current) return;
    this.current = to;
    this.swipe = null;
    this.hover(null);
    this.prepare();
    this.wake();
  }

  /** After a swipe: on to a box, or back to where it was. */
  private settle(box: number) {
    const before = this.current;
    this.turnTo(box);
    if (this.current !== before) this.events.onBox(this.current);
    this.wake();
  }

  /** Makes the badges of the box in view, and of its neighbours. */
  private prepare() {
    for (const { set, box } of this.badges) {
      if (!set || Math.abs(box - this.current) > 1) continue;
      this.medals.prepare(set).then(
        (news) => news && this.wake(),
        // It stays a plain star.
        () => {},
      );
    }
  }

  inspect(id: string | null) {
    if (this.inspecting === id) return;
    this.inspecting = id;
    this.canvas.style.touchAction = id ? "none" : "pan-y";
    this.canvas.style.cursor = id ? "grab" : "";
    this.hover(null);
    this.flipTo = null;
    if (id) {
      const badge = this.badges.find((b) => b.id === id);
      if (badge && this.engravedFor !== id) {
        this.engravedFor = id;
        this.renderer.texture(engraving(badge.engraving), this.engraved.texture);
      }
      // Comes up with a twirl.
      this.yaw = this.calm ? 0 : -Math.PI * 2;
      this.pitch = 0;
      this.spin = this.tip = 0;
      this.zoom = 1;
      this.touched = false;
    }
    this.wake();
  }

  /** Turns the held badge over. */
  flip() {
    const now = this.flipTo ?? this.yaw;
    this.flipTo = (Math.round(now / Math.PI) + 1) * Math.PI;
    this.spin = this.tip = 0;
    this.touched = true;
    this.wake();
  }

  /** Turns the held badge a little (the arrow keys). */
  nudge(yaw: number, pitch: number) {
    this.flipTo = null;
    this.touched = true;
    this.yaw += yaw;
    this.pitch = clamp(this.pitch + pitch, -1.2, 1.2);
    this.wake();
  }

  // --- pointer -----------------------------------------------------------------

  private spot(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private ray({ x, y }: { x: number; y: number }): Vec3 {
    const across = ((x / this.width) * 2 - 1) * FIELD * (this.width / this.height);
    const up = (1 - (y / this.height) * 2) * FIELD;
    return norm(add(this.basis.forward, add(mul(this.basis.right, across), mul(this.basis.up, up))));
  }

  /** The badge under a point. */
  private hit(at: { x: number; y: number }): string | null {
    if (this.opened < 0.8 || this.swipe || Math.abs(this.slide - this.current) > 0.05) return null;
    const ray = this.ray(at);
    let best: { id: string; far: number } | null = null;
    for (const b of this.badges) {
      if (b.box !== this.current) continue;
      const to = sub(b.home, this.eye);
      const far = dot(to, ray);
      const off = Math.sqrt(Math.max(0, dot(to, to) - far * far));
      if (off < BADGE_SIZE * 1.05 && (!best || far < best.far)) best = { id: b.id, far };
    }
    return best?.id ?? null;
  }

  private hover(id: string | null) {
    if (this.hovering === id) return;
    this.hovering = id;
    if (!this.inspecting) this.canvas.style.cursor = id ? "pointer" : "";
    this.wake();
  }

  private onDown(e: PointerEvent) {
    if (e.button !== 0) return;
    const at = this.spot(e);
    this.press.set(e.pointerId, at);
    if (this.press.size === 1) this.pressed = { ...at, moved: false, pinch: 0 };
    if (this.inspecting) {
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = "grabbing";
      this.spin = this.tip = 0;
    }
  }

  private onMove(e: PointerEvent) {
    const at = this.spot(e);
    this.pointer = at;
    // Let go outside the box.
    if (e.buttons === 0 && this.press.delete(e.pointerId)) this.pressed = this.swipe = null;
    const before = this.press.get(e.pointerId);
    if (before) this.press.set(e.pointerId, at);
    if (this.pressed && Math.hypot(at.x - this.pressed.x, at.y - this.pressed.y) > 6) this.pressed.moved = true;
    if (!this.inspecting && this.boxes > 1 && before && this.pressed?.moved && this.press.size === 1) {
      const dx = at.x - this.pressed.x;
      if (!this.swipe && Math.abs(dx) > Math.abs(at.y - this.pressed.y)) {
        this.swipe = { x: at.x, from: this.slide, at: at.x, speed: 0, time: e.timeStamp };
        this.canvas.setPointerCapture(e.pointerId);
        this.canvas.style.cursor = "grabbing";
        this.hover(null);
      }
    }
    if (this.swipe) {
      const swipe = this.swipe;
      const room = Math.max(260, this.width * 0.7);
      const to = swipe.from - (at.x - swipe.x) / room;
      // Stiff past the first and last.
      const in_ = clamp(to, 0, this.boxes - 1);
      this.slide = in_ + (to - in_) * 0.25;
      const ms = Math.max(1, e.timeStamp - swipe.time);
      swipe.speed = mix(swipe.speed, (swipe.at - at.x) / ms, 0.6);
      swipe.at = at.x;
      swipe.time = e.timeStamp;
    } else if (!this.inspecting) {
      this.hover(e.pointerType === "mouse" ? this.hit(at) : null);
    } else if (before && this.pressed) {
      if (this.press.size >= 2) {
        const [a, b] = [...this.press.values()];
        const apart = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pressed.pinch) this.zoom = clamp(this.zoom * (apart / this.pressed.pinch), 0.7, 1.7);
        this.pressed.pinch = apart;
        this.pressed.moved = true;
      } else if (this.pressed.moved) {
        const dx = (at.x - before.x) * 0.011;
        const dy = (at.y - before.y) * 0.011;
        this.flipTo = null;
        this.touched = true;
        this.yaw += dx;
        this.pitch = clamp(this.pitch + dy, -1.2, 1.2);
        this.spin = mix(this.spin, dx * 60, 0.5);
        this.tip = mix(this.tip, dy * 60, 0.5);
      }
    }
    this.wake();
  }

  private onUp(e: PointerEvent, kept: boolean) {
    const held = this.press.delete(e.pointerId);
    if (this.press.size > 0) {
      if (this.pressed) this.pressed.pinch = 0;
      return;
    }
    const pressed = this.pressed;
    this.pressed = null;
    const swipe = this.swipe;
    if (swipe) {
      this.swipe = null;
      this.canvas.style.cursor = "";
      const moved = this.slide - swipe.from;
      const flicked = e.timeStamp - swipe.time < 80 && Math.abs(swipe.speed) > 0.35 && swipe.speed * moved > 0 && Math.abs(moved) > 0.04;
      const on = kept && (flicked || Math.abs(moved) > 0.22);
      this.settle(on ? this.current + Math.sign(moved) : this.current);
      return;
    }
    if (this.inspecting) this.canvas.style.cursor = "grab";
    if (!kept || !held || !pressed || pressed.moved) return;
    const at = this.spot(e);
    if (!this.inspecting) {
      const id = this.hit(at);
      if (id) this.events.onInspect(id);
      return;
    }
    // Beside the badge: put it back.
    if (Math.hypot(at.x - this.width / 2, at.y - this.height * 0.45) > Math.min(this.width, this.height) * 0.36 * this.zoom) this.events.onInspect(null);
  }

  // --- layout ------------------------------------------------------------------

  private resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth || 1;
    this.height = this.canvas.clientHeight || 1;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    const cols = this.width / this.height < 0.95 ? 3 : 4;
    if (cols !== this.cols) {
      this.cols = cols;
      const model = (this.model = badgeBox(cols, PLACES / cols));
      const meshes = (p: BoxPart): Meshes => {
        const of = (s: Shape) => this.renderer.mesh(s);
        return { wood: of(p.wood), gold: of(p.gold), velvet: of(p.velvet) };
      };
      this.box = meshes(model.box);
      this.lid = meshes(model.lid);
      this.plaque = this.renderer.mesh(model.plaque);
      this.place();
    }
    this.fit();
    if (this.last) this.render();
    this.wake();
  }

  private place() {
    const homes = this.model?.homes ?? [];
    this.badges = (homes.length ? this.list : []).map((b, i) => ({
      up: 0,
      hover: 0,
      ...this.badges.find((old) => old.id === b.id),
      ...b,
      box: Math.floor(i / homes.length),
      home: homes[i % homes.length],
    }));
    if (this.inspecting && !this.badges.some((b) => b.id === this.inspecting)) this.inspect(null);
  }

  /** Stands the camera where the whole box is in view. */
  private fit() {
    if (!this.model) return;
    const aspect = this.width / this.height;
    const tall = aspect < 0.95;
    const tilt = tall ? 0.98 : 0.84;
    this.basis = basisOf([0, -Math.sin(tilt), -Math.cos(tilt)]);
    const { right, up, forward } = this.basis;
    const points = boxCorners(this.model, tall ? 0.8 : 0.5);
    this.target = [0, BOX_HEIGHT / 2, 0];
    for (let i = 0; i < 12; i++) {
      let top = 0;
      let bottom = 0;
      let side = 0;
      for (const p of points) {
        const to = sub(p, this.target);
        const near = dot(to, forward);
        const y = dot(to, up) / FIELD;
        top = Math.max(top, y - near);
        bottom = Math.max(bottom, -y - near);
        side = Math.max(side, Math.abs(dot(to, right)) / (FIELD * aspect) - near);
      }
      this.distance = Math.max(top, bottom, side) * 1.05;
      this.target = add(this.target, mul(up, (top - bottom) * FIELD * 0.4));
    }
    // A box this far along is out of view.
    this.apart = this.model.width / 2 + 1.5 + Math.max(...points.map((p) => (dot(sub(p, this.target), forward) + this.distance) * FIELD * aspect));
    this.aim();
  }

  /** How far along a box stands from the middle. */
  private along(box: number) {
    return (box - this.slide) * this.apart;
  }

  private aim() {
    const tilt = Math.asin(-this.basis.forward[1]);
    const around = this.lean * 0.07;
    this.basis = basisOf([-Math.sin(around) * Math.cos(tilt), -Math.sin(tilt), -Math.cos(around) * Math.cos(tilt)]);
    this.eye = sub(this.target, mul(this.basis.forward, this.distance));
  }

  // --- animation ---------------------------------------------------------------

  private wake() {
    if (!this.frame && !this.stopped) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (time: number) => {
    this.frame = 0;
    if (this.stopped) return;
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 1 / 60;
    this.last = time;
    const busy = this.animate(dt, time);
    this.render();
    if (busy) this.wake();
    else this.last = time - 16;
  };

  /** Moves everything a step; true while something is still moving. */
  private animate(dt: number, time: number): boolean {
    let busy = false;
    const ease = (from: number, to: number, speed: number, tiny = 0.002) => {
      if (this.calm || Math.abs(to - from) < tiny) return to;
      busy = true;
      return from + (to - from) * (1 - Math.exp(-speed * dt));
    };

    if (this.opened < 1) {
      busy = true;
      if (time > this.openAt) this.opened = Math.min(1, this.opened + dt / 2.1);
    }

    if (!this.swipe) this.slide = ease(this.slide, this.current, 6.5, 0.0005);

    this.lean = ease(this.lean, this.pointer && !this.inspecting && !this.calm ? (this.pointer.x / this.width) * 2 - 1 : 0, 4);
    this.aim();

    for (const b of this.badges) {
      b.up = ease(b.up, b.id === this.inspecting ? 1 : 0, 6, 0.001);
      b.hover = ease(b.hover, b.id === this.hovering && !this.inspecting ? 1 : 0, 10);
    }

    // The little lamp follows the pointer; once, as the box opens, it sweeps by itself.
    const sweep = this.opened > 0.45 && this.opened < 1 ? (this.opened - 0.45) / 0.55 : null;
    let at: Vec3 | null = null;
    if (this.pointer && !this.inspecting) {
      const ray = this.ray(this.pointer);
      at = add(add(this.eye, mul(ray, (BOX_HEIGHT - this.eye[1]) / ray[1])), [0, 1.3, 0]);
    } else if (sweep !== null && this.model) {
      at = [mix(-0.7, 0.7, sweep) * this.model.width, BOX_HEIGHT + 1.4, 0.6];
    }
    if (at) this.glow.at = this.glow.power < 0.05 ? at : mix3(this.glow.at, at, 1 - Math.exp(-12 * dt));
    this.glow.power = ease(this.glow.power, at ? 2.2 : 0, 5, 0.01);

    if (this.inspecting) {
      busy = true;
      if (this.press.size === 0) {
        if (this.flipTo !== null) {
          this.yaw = ease(this.yaw, this.flipTo, 7);
          this.pitch = ease(this.pitch, 0, 7);
          if (this.yaw === this.flipTo) this.flipTo = null;
        } else if (!this.touched) {
          // Until it's touched, it settles and sways a little.
          const sway = this.calm ? 0 : Math.sin(time / 1300) * 0.28;
          this.yaw = ease(this.yaw, sway, 3.2, 0);
          this.pitch = ease(this.pitch, this.calm ? 0 : Math.cos(time / 1700) * 0.1, 3.2, 0);
        } else {
          this.yaw += this.spin * dt;
          this.pitch = clamp(this.pitch + this.tip * dt, -1.2, 1.2);
          this.spin *= Math.exp(-2.2 * dt);
          this.tip *= Math.exp(-4 * dt);
        }
      }
      // Still and calm: nothing to draw.
      if (this.calm && this.press.size === 0) busy = Math.abs(this.spin) + Math.abs(this.tip) > 0.01;
    }
    return busy;
  }

  private render() {
    const { model, box, lid, plaque } = this;
    if (!model || !box || !lid || !plaque) return;
    const inspected = this.badges.find((b) => b.id === this.inspecting);
    const veil = smooth(0, 1, Math.max(0, ...this.badges.map((b) => b.up))) * 0.8;

    const draws: Draw[] = [{ mesh: this.table, material: TABLE, at: compose([0, -0.34, 0], rotation(X, -Math.PI / 2)) }];
    for (let i = 0; i < this.boxes; i++) {
      const off = Math.abs(i - this.slide);
      if (off > 0.999) continue;
      const x = this.along(i);
      // Boxes shut as they leave and open as they arrive.
      const open = this.calm ? this.opened : this.opened * (1 - smooth(0.12, 0.75, off));
      const swing = open < 0.5 ? 4 * open ** 3 : 1 - (-2 * open + 2) ** 3 / 2;
      const boxAt = compose([x, 0, 0]);
      const lidAt = compose([x, BOX_HEIGHT, -model.depth / 2], rotation(X, LID_OPEN * swing));
      for (const [meshes, at] of [[box, boxAt], [lid, lidAt]] as const) {
        draws.push({ mesh: meshes.wood, material: WOODEN, at }, { mesh: meshes.gold, material: BRASS, at }, { mesh: meshes.velvet, material: VELVETY, at });
      }
      draws.push({ mesh: plaque, material: this.plaqueMaterial, at: boxAt });
    }
    const held: Draw[] = [];
    for (const b of this.badges) {
      if (b.up === 0 && Math.abs(b.box - this.slide) > 0.999) continue;
      (b.up > 0 ? held : draws).push(...this.medals.parts(b.set, this.badgeAt(b), this.engraved));
    }

    this.renderer.draw({
      camera: multiply(perspective(FIELD, this.width / this.height, 1, 90), viewMatrix(this.eye, this.basis)),
      eye: this.eye,
      lamp: inspected ? add(this.eye, [3, 4, 0]) : this.glow.at,
      lampPower: inspected ? 0 : this.glow.power,
      draws,
      veil,
      held,
    });
  }

  private badgeAt(b: Placed): Mat4 {
    const flat = rotation(X, -Math.PI / 2 + 0.3 + b.hover * 0.15);
    const rest: Vec3 = add(b.home, [this.along(b.box), 0.16 + b.hover * 0.45, b.hover * 0.1]);
    if (b.up === 0) return compose(rest, flat, BADGE_SIZE);
    const t = smooth(0, 1, b.up);
    const { forward, up } = this.basis;
    const narrow = Math.min(1, this.width / this.height);
    const far = BADGE_SIZE / (FIELD * narrow * 0.58 * this.zoom);
    const front = add(add(this.eye, mul(forward, far)), mul(up, far * FIELD * 0.1));
    const toward = multiplyQuat(rotation(Y, Math.atan2(-forward[0], -forward[2])), rotation(X, Math.asin(forward[1])));
    const turn: Quat = multiplyQuat(rotation(X, this.pitch), rotation(Y, this.yaw));
    return compose(mix3(rest, front, t), slerp(flat, multiplyQuat(toward, turn), t), BADGE_SIZE);
  }
}

// ---------------------------------------------------------------------------
// Things cut into metal
// ---------------------------------------------------------------------------

function picture(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
  }
  return [canvas, ctx];
}

/** Text as if cut in: dark, with light on the lower lip. */
function cut(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, room: number) {
  ctx.fillStyle = "#2a1a02";
  ctx.fillText(text, x, y, room);
}

function title(): HTMLCanvasElement {
  const [canvas, ctx] = picture(1040, 200);
  if (!ctx) return canvas;
  ctx.font = "600 112px Georgia, 'Times New Roman', serif";
  ctx.letterSpacing = "22px";
  cut(ctx, "BADGE BOX", 531, 106, 960);
  ctx.strokeStyle = "#8a6420";
  ctx.lineWidth = 5;
  ctx.strokeRect(14, 14, 1012, 172);
  return canvas;
}

/** What's engraved on a badge's back, as heights: white is the surface, black the bottom of a cut. */
function engraving(lines: string[]): HTMLCanvasElement {
  const size = 1024;
  const mid = size / 2;
  const [canvas, ctx] = picture(size, size);
  if (!ctx) return canvas;
  ctx.strokeStyle = ctx.fillStyle = "#000";
  // The sloping sides of the cuts.
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 7;
  for (const [r, width] of [[480, 9], [458, 4]]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(mid, mid, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Long lines wrap at a space, to at most two.
  const fitted = lines.flatMap((line) => {
    if (line.length <= 18) return [line];
    const at = line.lastIndexOf(" ", Math.ceil(line.length * 0.6));
    return at > 0 ? [line.slice(0, at), line.slice(at + 1)] : [line];
  });
  const gap = 126;
  fitted.forEach((line, i) => {
    const y = mid + (i - (fitted.length - 1) / 2) * gap;
    ctx.font = `700 ${i === 0 ? 84 : 88}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(line, mid, y, 2 * Math.sqrt(Math.max(0, 425 ** 2 - (y - mid) ** 2)));
  });
  return canvas;
}
