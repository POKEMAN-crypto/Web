import { boxColor, dividerColor, type BoxItem } from "@/lib/boxes/model";

// The bulk box in three dimensions, drawn on a 2D canvas.
//
// Space is in millimetres: x runs across the rows, y up, z away from the
// viewer (0 is the inside of the front wall). The camera looks straight down
// the rows from above with a shifted lens, like a product photo: everything
// facing the viewer (the cards) stays rectangular and only shrinks with
// distance. That is what lets thousands of cards be drawn every frame.

export const CARD_W = 63;
export const CARD_H = 88;
const ROW_W = 70;
const ROW_L = 400;
const WALL = 4;
const WALL_H = 78;
/** The front wall is cut low so the first cards show. */
const LIP_H = 46;
const DIVIDER_H = 104;
const FIRST_Z = 6;
/** Card spacing when there is room; a full row squeezes together. */
const MAX_GAP = 7;
const EYE_DISTANCE = 340;
const LIFT = 74;

export interface Camera {
  /** Pixels per millimetre at z = 0 times EYE_DISTANCE. */
  f: number;
  eyeX: number;
  eyeY: number;
  cx: number;
  horizon: number;
}

const rowLeft = (row: number) => WALL + row * (ROW_W + WALL);
const boxWidth = (rows: number) => WALL + rows * (ROW_W + WALL);
const scaleAt = (cam: Camera, z: number) => cam.f / (EYE_DISTANCE + z);
const toX = (cam: Camera, x: number, s: number) => cam.cx + (x - cam.eyeX) * s;
const toY = (cam: Camera, y: number, s: number) => cam.horizon + (cam.eyeY - y) * s;

/** A camera that fits the whole box, or one row (with its neighbours peeking in), into w × h pixels. */
export function fitCamera(w: number, h: number, rows: number, focus: number | null): Camera {
  const margin = 10;
  const tall = CARD_H + LIFT + 10;
  const far = EYE_DISTANCE / (EYE_DISTANCE + ROW_L);
  const wide = focus === null ? boxWidth(rows) + 16 : ROW_W + 44;
  // High enough above the cards to look down the rows.
  const eyeY = 330;
  const s0 = Math.min(w / wide, (h - 2 * margin) / (eyeY * (1 - far) + tall * far));
  const s1 = s0 * far;
  const y = Math.min(480, Math.max(eyeY, (h - 2 * margin - tall * s1) / (s0 - s1)));
  const used = y * (s0 - s1) + tall * s1;
  return {
    f: s0 * EYE_DISTANCE,
    // A row's own middle, leaning toward the box's so an outer row doesn't leave half the view empty.
    eyeX: focus === null ? boxWidth(rows) / 2 : (rowLeft(focus) + ROW_W / 2) * 0.82 + (boxWidth(rows) / 2) * 0.18,
    eyeY: y,
    cx: w / 2,
    horizon: h - Math.max(margin, (h - used) / 2) - y * s0,
  };
}

/** Where item i of n stands. */
export function itemZ(i: number, n: number): number {
  return FIRST_Z + i * gapFor(n);
}
const gapFor = (n: number) => Math.min(MAX_GAP, (ROW_L - FIRST_Z - 8) / Math.max(1, n));

/** A steady pseudo-random number from 0 to 1 for a string. */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return ((h >>> 0) % 10007) / 10007;
}

// ---------------------------------------------------------------------------
// What's under the pointer
// ---------------------------------------------------------------------------

/** The row and depth a point on the canvas is over, at the height of the cards' tops. */
export function pointToPlace(cam: Camera, rows: number, px: number, py: number): { row: number; z: number } | null {
  const s = (py - cam.horizon) / (cam.eyeY - CARD_H);
  if (s <= 0) return null;
  const z = cam.f / s - EYE_DISTANCE;
  if (z > ROW_L + 60) return null;
  const at = scaleAt(cam, Math.min(ROW_L, Math.max(0, z)));
  const x = cam.eyeX + (px - cam.cx) / at;
  if (x < 0 || x > boxWidth(rows)) return null;
  // Below the box's front edge.
  if (py > toY(cam, 0, scaleAt(cam, -WALL))) return null;
  return { row: Math.min(rows - 1, Math.max(0, Math.floor((x - WALL / 2) / (ROW_W + WALL)))), z };
}

/** The index in a row of n items nearest to depth z. */
export function indexAt(z: number, n: number): number {
  return Math.min(n - 1, Math.max(0, Math.round((z - FIRST_Z) / gapFor(n))));
}

/** The card at a point: its row and index, or null past the last card. */
export function cardAt(cam: Camera, rows: BoxItem[][], px: number, py: number): { row: number; index: number } | null {
  const place = pointToPlace(cam, rows.length, px, py);
  if (!place) return null;
  const items = rows[place.row];
  if (items.length === 0 || place.z > itemZ(items.length - 1, items.length) + 30) return null;
  const at = indexAt(place.z, items.length);
  for (let d = 0; d < items.length; d++) {
    if (items[at + d]?.kind === "card") return { row: place.row, index: at + d };
    if (items[at - d]?.kind === "card") return { row: place.row, index: at - d };
  }
  return null;
}

/** The divider whose tab is at a point (the nearest one). */
export function dividerAt(cam: Camera, rows: BoxItem[][], px: number, py: number): { row: number; index: number } | null {
  let best: { row: number; index: number; z: number } | null = null;
  rows.forEach((items, row) => {
    items.forEach((item, index) => {
      if (item.kind !== "divider") return;
      const z = itemZ(index, items.length);
      const s = scaleAt(cam, z);
      const left = toX(cam, rowLeft(row) + 1, s);
      const top = toY(cam, DIVIDER_H, s);
      // At least a fingertip tall.
      const height = Math.max((DIVIDER_H - CARD_H) * s, 14);
      if (px < left || px > left + (ROW_W - 2) * s || py < top - 2 || py > top + height) return;
      if (!best || z < best.z) best = { row, index, z };
    });
  });
  return best;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** Where an item is right now, easing toward where it belongs. */
export interface ItemMotion {
  z: number;
  lift: number;
  /** Extra height while being thrown in. */
  drop: number;
}

export interface Scene {
  cam: Camera;
  width: number;
  height: number;
  color: string;
  name: string;
  rows: BoxItem[][];
  motion: Map<string, ItemMotion>;
  activeId: string | null;
  hoverDividerId: string | null;
  dragId: string | null;
  grain: CanvasPattern | null;
  font: string;
  /** The card's picture once loaded; asking for it starts loading it. */
  image: (cardId: string, urgent: boolean) => HTMLImageElement | null;
  cardName: (cardId: string) => string;
}

type Ctx = CanvasRenderingContext2D;

function quad(ctx: Ctx, points: [number, number][]) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** A long wall's side (facing the viewer's line of sight) from the front to the back. */
function drawSide(ctx: Ctx, cam: Camera, x: number, base: string, shade: number) {
  const s0 = scaleAt(cam, 0);
  const s1 = scaleAt(cam, ROW_L);
  quad(ctx, [
    [toX(cam, x, s0), toY(cam, WALL_H, s0)],
    [toX(cam, x, s1), toY(cam, WALL_H, s1)],
    [toX(cam, x, s1), toY(cam, 0, s1)],
    [toX(cam, x, s0), toY(cam, 0, s0)],
  ]);
  ctx.fillStyle = base;
  ctx.fill();
  const g = ctx.createLinearGradient(0, toY(cam, WALL_H, s1), 0, toY(cam, 0, s0));
  g.addColorStop(0, `rgba(0,0,0,${shade + 0.2})`);
  g.addColorStop(1, `rgba(0,0,0,${shade})`);
  ctx.fillStyle = g;
  ctx.fill();
}

/** A wall's cut top edge, seen from above. */
function drawRim(ctx: Ctx, cam: Camera, x: number, rim: string) {
  const s0 = scaleAt(cam, -WALL);
  const s1 = scaleAt(cam, ROW_L);
  quad(ctx, [
    [toX(cam, x, s0), toY(cam, WALL_H, s0)],
    [toX(cam, x, s1), toY(cam, WALL_H, s1)],
    [toX(cam, x + WALL, s1), toY(cam, WALL_H, s1)],
    [toX(cam, x + WALL, s0), toY(cam, WALL_H, s0)],
  ]);
  const g = ctx.createLinearGradient(0, toY(cam, WALL_H, s1), 0, toY(cam, WALL_H, s0));
  g.addColorStop(0, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.fillStyle = g;
  ctx.fill();
  // The fold down the middle of doubled cardboard.
  ctx.beginPath();
  ctx.moveTo(toX(cam, x + WALL / 2, s0), toY(cam, WALL_H, s0));
  ctx.lineTo(toX(cam, x + WALL / 2, s1), toY(cam, WALL_H, s1));
  ctx.strokeStyle = "rgba(0,0,0,0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** What a card's top edge looks like from above: older sets have yellow borders, recent ones grey. */
function edgeColor(cardId: string): string {
  const h = hash01(cardId);
  const recent = /^\w\w:(sv|me)/.test(cardId);
  return recent ? `hsl(220 6% ${68 + h * 14}%)` : `hsl(${46 + h * 6} ${58 + h * 20}% ${58 + h * 12}%)`;
}

const edgeCache = new Map<string, string>();
function cachedEdge(cardId: string): string {
  let c = edgeCache.get(cardId);
  if (!c) edgeCache.set(cardId, (c = edgeColor(cardId)));
  return c;
}

export function drawScene(ctx: Ctx, scene: Scene) {
  const { cam, width, height, rows } = scene;
  const n = rows.length;
  const box = boxColor(scene.color);
  ctx.clearRect(0, 0, width, height);

  const near = scaleAt(cam, 0);
  const front = scaleAt(cam, -WALL);
  const back = scaleAt(cam, ROW_L);
  const W = boxWidth(n);

  // Soft shadow on the table.
  const shadowY = toY(cam, 0, front);
  const shadow = ctx.createRadialGradient(cam.cx, 0, 0, cam.cx, 0, (W * front) / 1.7);
  shadow.addColorStop(0, "rgba(0,0,0,0.75)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.translate(0, shadowY);
  ctx.scale(1, 0.07);
  ctx.fillStyle = shadow;
  ctx.fillRect(0, -height, width, height * 2);
  ctx.restore();

  // Floor and back wall, inside.
  quad(ctx, [
    [toX(cam, 0, near), toY(cam, 0, near)],
    [toX(cam, W, near), toY(cam, 0, near)],
    [toX(cam, W, back), toY(cam, 0, back)],
    [toX(cam, 0, back), toY(cam, 0, back)],
  ]);
  ctx.fillStyle = box.inside;
  ctx.fill();
  const floor = ctx.createLinearGradient(0, toY(cam, 0, back), 0, toY(cam, 0, near));
  floor.addColorStop(0, "rgba(0,0,0,0.6)");
  floor.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = floor;
  ctx.fill();

  const bx = toX(cam, 0, back);
  const bTop = toY(cam, WALL_H, back);
  ctx.fillStyle = box.inside;
  ctx.fillRect(bx, bTop, W * back, WALL_H * back);
  const bg = ctx.createLinearGradient(0, bTop, 0, toY(cam, 0, back));
  bg.addColorStop(0, "rgba(0,0,0,0.15)");
  bg.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = bg;
  ctx.fillRect(bx, bTop, W * back, WALL_H * back);
  ctx.fillStyle = box.rim;
  ctx.fillRect(bx, toY(cam, WALL_H, scaleAt(cam, ROW_L + WALL)) - 1, W * back, Math.max(2, WALL * back * 0.6));

  // Rows from the outside in, so nearer rows cover farther ones; each row's
  // outer wall goes in before its cards.
  const eyeRow = Math.min(n - 1, Math.max(0, Math.floor((cam.eyeX - WALL / 2) / (ROW_W + WALL))));
  const leftWall = (r: number) => {
    drawSide(ctx, cam, rowLeft(r), box.inside, 0.18);
    drawRim(ctx, cam, rowLeft(r) - WALL, box.rim);
  };
  const rightWall = (r: number) => {
    drawSide(ctx, cam, rowLeft(r) + ROW_W, box.inside, 0.3);
    drawRim(ctx, cam, rowLeft(r) + ROW_W, box.rim);
  };
  for (let r = 0; r < eyeRow; r++) {
    leftWall(r);
    drawRow(ctx, scene, r);
  }
  for (let r = n - 1; r > eyeRow; r--) {
    rightWall(r);
    drawRow(ctx, scene, r);
  }
  leftWall(eyeRow);
  rightWall(eyeRow);
  drawRow(ctx, scene, eyeRow);

  drawFront(ctx, scene);

  // The card in hand goes over everything.
  if (scene.activeId !== null) {
    for (let r = 0; r < n; r++) {
      const i = rows[r].findIndex((item) => item.id === scene.activeId);
      if (i >= 0) drawActive(ctx, scene, r, i);
    }
  }
}

function drawFront(ctx: Ctx, scene: Scene) {
  const { cam, rows } = scene;
  const n = rows.length;
  const box = boxColor(scene.color);
  const s = scaleAt(cam, -WALL);
  const inner = scaleAt(cam, 0);
  const W = boxWidth(n);
  const x0 = toX(cam, 0, s);
  const x1 = toX(cam, W, s);
  const lip = toY(cam, LIP_H, s);
  const bottom = toY(cam, 0, s);
  const top = toY(cam, WALL_H, s);

  // The low wall's cut top.
  quad(ctx, [
    [x0, lip],
    [toX(cam, 0, inner), toY(cam, LIP_H, inner)],
    [toX(cam, W, inner), toY(cam, LIP_H, inner)],
    [x1, lip],
  ]);
  ctx.fillStyle = box.rim;
  ctx.fill();

  // The outline: low in front of each row, up to full height at the walls.
  const post = (WALL / 2 + 3) * s;
  const curve = 9 * s;
  ctx.beginPath();
  ctx.moveTo(x0, bottom);
  ctx.lineTo(x0, top);
  for (let r = 0; r < n; r++) {
    const a = toX(cam, rowLeft(r) - WALL / 2, s);
    const b = toX(cam, rowLeft(r) + ROW_W + WALL / 2, s);
    ctx.lineTo(a + post - curve * 0.2, top);
    ctx.bezierCurveTo(a + post + curve * 0.4, top, a + post, lip, a + post + curve, lip);
    ctx.lineTo(b - post - curve, lip);
    ctx.bezierCurveTo(b - post, lip, b - post - curve * 0.4, top, b - post + curve * 0.2, top);
  }
  ctx.lineTo(x1, top);
  ctx.lineTo(x1, bottom);
  ctx.closePath();
  ctx.fillStyle = box.face;
  ctx.fill();
  if (scene.grain) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = scene.grain;
    ctx.fill();
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, "rgba(255,255,255,0.1)");
  g.addColorStop(0.5, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = box.rim;
  ctx.lineWidth = Math.max(1, 0.7 * s);
  ctx.stroke();

  // The label stuck on the front.
  const size = Math.min(26, Math.max(11, 11 * s));
  ctx.font = `600 ${size}px ${scene.font}`;
  const room = Math.min(x1, scene.width) - Math.max(x0, 0) - 24;
  const textW = Math.min(ctx.measureText(scene.name).width, room - size * 2);
  const lw = textW + size * 2;
  const lh = size * 1.9;
  const mid = (Math.max(x0, 0) + Math.min(x1, scene.width)) / 2;
  const ly = lip + (bottom - lip - lh) / 2 + 1;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.beginPath();
  ctx.roundRect(mid - lw / 2, ly, lw, lh, 3);
  ctx.fillStyle = scene.color === "white" ? "#e2ddd0" : "#f4f1e8";
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#26272b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(scene.name, mid, ly + lh / 2 + 1, textW);
}

interface Placed {
  s: number;
  left: number;
  top: number;
  width: number;
}

function place(scene: Scene, row: number, item: BoxItem): Placed {
  const { cam } = scene;
  const m = scene.motion.get(item.id) ?? { z: 0, lift: 0, drop: 0 };
  const s = scaleAt(cam, m.z);
  const divider = item.kind === "divider";
  const w = divider ? ROW_W - 2 : CARD_W;
  const h = divider ? DIVIDER_H : CARD_H;
  // Loose cards never line up perfectly.
  const jx = divider ? 0 : (hash01(item.id) - 0.5) * 3.4;
  const jy = divider ? 0 : hash01(`${item.id}y`) * -1.6;
  return {
    s,
    left: toX(cam, rowLeft(row) + (ROW_W - w) / 2 + jx, s),
    top: toY(cam, h + jy + m.lift * LIFT + m.drop, s),
    width: w * s,
  };
}

function drawRow(ctx: Ctx, scene: Scene, row: number) {
  const items = scene.rows[row];
  const placed = items.map((item) => place(scene, row, item));
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.id === scene.activeId) continue;
    const p = placed[i];
    if (p.left > scene.width || p.left + p.width < 0) continue;
    if (item.kind === "divider") {
      drawDivider(ctx, scene, item.label, item.color, p, item.id === scene.hoverDividerId || item.id === scene.dragId);
      continue;
    }
    // How much shows above whatever stands in front.
    const shows = i === 0 ? CARD_H * p.s : placed[i - 1].top - p.top;
    drawCard(ctx, scene, item.cardId, p, shows);
  }
}

function drawCard(ctx: Ctx, scene: Scene, cardId: string, p: Placed, shows: number) {
  const h = CARD_H * p.s;
  // Only thick enough slices are worth a picture.
  const img = shows >= 4 ? scene.image(cardId, shows > h * 0.3) : null;
  if (img) {
    // The visible slice (plus some slack, for neighbours that sit askew).
    const part = Math.min(1, (Math.max(shows, 0) + 12) / h);
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * part, p.left, p.top, p.width, h * part);
  } else {
    ctx.fillStyle = cachedEdge(cardId);
    ctx.fillRect(p.left, p.top, p.width, Math.min(h, Math.max(shows, 0) + 12));
    // Standing at the front without a picture (yet): its name.
    if (shows > h * 0.4) drawBlank(ctx, scene, cardId, p.left, p.top, p.width, h);
  }
  // The card in front casts a little shadow; every edge catches some light.
  if (shows < h) {
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(p.left, p.top + Math.max(0.6, shows - 1.5), p.width, 14);
  }
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(p.left, p.top, p.width, Math.min(1, Math.max(0.35, shows * 0.3)));
}

/** A card face without a picture: just its name. */
function drawBlank(ctx: Ctx, scene: Scene, cardId: string, left: number, top: number, w: number, h: number) {
  const b = w * 0.045;
  ctx.fillStyle = "#1c2130";
  ctx.fillRect(left + b, top + b, w - 2 * b, h - 2 * b);
  ctx.fillStyle = "#e9ecf2";
  ctx.font = `600 ${Math.max(9, w * 0.085)}px ${scene.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(scene.cardName(cardId), left + w / 2, top + h * 0.2, w * 0.84);
}

function drawDivider(ctx: Ctx, scene: Scene, label: string, color: string, p: Placed, hot: boolean) {
  const { color: fill, ink } = dividerColor(color);
  const h = DIVIDER_H * p.s;
  const r = 3.5 * p.s;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = -1;
  ctx.beginPath();
  ctx.roundRect(p.left, p.top, p.width, h, [r, r, 0, 0]);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(0, p.top, 0, p.top + h * 0.35);
  g.addColorStop(0, "rgba(255,255,255,0.22)");
  g.addColorStop(0.35, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(0,0,0,0.2)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = hot ? "#f5c542" : "rgba(0,0,0,0.35)";
  ctx.lineWidth = hot ? 2.5 : 1;
  ctx.stroke();
  if (label) {
    const size = Math.max(8, 9.5 * p.s);
    ctx.font = `700 ${size}px ${scene.font}`;
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, p.left + p.width / 2, p.top + ((DIVIDER_H - CARD_H) * p.s) / 2 + 1, p.width * 0.92);
  }
}

/** The lifted card: held up out of the row and a little nearer, so it can be seen. */
function drawActive(ctx: Ctx, scene: Scene, row: number, index: number) {
  const items = scene.rows[row];
  const item = items[index];
  if (item.kind !== "card") return;
  const p = place(scene, row, item);
  const lift = Math.min(1, scene.motion.get(item.id)?.lift ?? 0);
  const h = CARD_H * p.s;
  const frontItem = items[index - 1];
  const cut = frontItem ? place(scene, row, frontItem).top : toY(scene.cam, LIP_H, scaleAt(scene.cam, -WALL));

  const want = Math.min(scene.width * 0.44, scene.height * 0.4, 230);
  const grow = 1 + Math.max(0, want / p.width - 1) * lift * 0.8;
  const w = p.width * grow;
  const ah = h * grow;
  const left = Math.min(scene.width - w - 4, Math.max(4, p.left - (w - p.width) / 2));
  const top = Math.max(4, p.top - (ah - h) * 0.82);
  const r = w * 0.045;

  ctx.save();
  // Still tucked behind what's in front of it, unless that would hide most of it.
  ctx.beginPath();
  ctx.rect(0, 0, scene.width, Math.max(cut, top + ah * 0.86 * lift));
  ctx.clip();
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${0.65 * lift})`;
  ctx.shadowBlur = 26 * lift;
  ctx.shadowOffsetY = 8 * lift;
  ctx.beginPath();
  ctx.roundRect(left, top, w, ah, r);
  ctx.fillStyle = cachedEdge(item.cardId);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(left, top, w, ah, r);
  ctx.clip();
  const img = scene.image(item.cardId, true);
  if (img) {
    ctx.drawImage(img, left, top, w, ah);
  } else {
    drawBlank(ctx, scene, item.cardId, left, top, w, ah);
  }
  ctx.restore();
}
