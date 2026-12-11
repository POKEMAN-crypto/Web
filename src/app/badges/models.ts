// The Badge Box and the badges, modelled. Plain shapes; scene.ts lights and moves them.

import { compose, rotation, smooth, type Quat, type Vec3 } from "@/lib/webgl/math";
import { block, circle, cord, cushion, face, facets, lathe, raise, ring, roundOff, Shape, sheet, sphere, star, type Vec2 } from "@/lib/webgl/shapes";

/** A badge is about this wide from middle to tip, once in the box. */
export const BADGE_SIZE = 0.86;

// ---------------------------------------------------------------------------
// The Master Set Star. Faces +z, one unit from middle to tip.
// ---------------------------------------------------------------------------

export interface BadgeModel {
  gold: Shape;
  silver: Shape;
  /** The sunken, hammered field the star stands on. */
  antique: Shape;
  /** The engraved plate on the back. */
  plate: Shape;
}

export function masterSetStar(): BadgeModel {
  const gold = new Shape();
  const silver = new Shape();
  const antique = new Shape();

  // A silver medallion with sunbeams, in a gold rim set with beads.
  silver.add(lathe([[0, -0.07], [0.8, -0.07], [0.84, -0.04], [0.84, 0.03], [0.78, 0.03]], 72, "z", 0.6));
  const beams = 60;
  for (let i = 0; i < beams; i++) {
    const at = (a: number, r: number, z: number): Vec3 => [Math.cos((a / beams) * Math.PI * 2) * r, Math.sin((a / beams) * Math.PI * 2) * r, z];
    for (const side of [0, 1]) {
      // Each beam is a little roof: up to its ridge, then down.
      const a0 = i + side * 0.5;
      const a1 = a0 + 0.5;
      const z0 = side ? 0.07 : 0.03;
      const z1 = side ? 0.03 : 0.07;
      const lean = ((side ? 1 : -1) * 0.04 * beams) / (Math.PI * 0.5);
      const mid = ((a0 + a1) / 2 / beams) * Math.PI * 2;
      const n: Vec3 = [-Math.sin(mid) * lean, Math.cos(mid) * lean, 1];
      silver.quad(silver.point(at(a0, 0.2, 0.05), n), silver.point(at(a0, 0.78, z0), n), silver.point(at(a1, 0.78, z1), n), silver.point(at(a1, 0.2, 0.05), n));
    }
  }
  gold.add(ring(0.83, 0.045, 72, "z"), compose([0, 0, 0.02]));
  const bead = sphere(0.022, 8);
  for (let i = 0; i < 54; i++) {
    const a = (i / 54) * Math.PI * 2;
    gold.add(bead, compose([Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0.065]));
  }

  // The star: a thick bevelled frame, a dark hammered field, and a faceted star on it.
  const outline = roundOff(star(1.06, 0.53), 0.06);
  gold.add(raise(outline, [[0.95, 0.04], [0.99, 0.06], [1, 0.09], [1, 0.15], [0.985, 0.185], [0.955, 0.2], [0.87, 0.2], [0.845, 0.19], [0.83, 0.165], [0.825, 0.12]], false));
  antique.add(face(outline, 0.83, 0.12));
  const gem = star(0.78, 0.36);
  gold.add(raise(gem, [[1, 0.11], [1, 0.17]], false));
  gold.add(facets(gem, 0.17, 0.4));

  // The back: a gold cover, a pin, and an engraved plate.
  gold.add(lathe([[0, -0.075], [0.79, -0.075]], 48, "z"));
  gold.add(ring(0.6, 0.02, 64, "z"), compose([0, 0, -0.08]));
  gold.add(block(0.8, 0.035, 0.035, 0.015), compose([0, 0.68, -0.14]));
  for (const x of [-0.36, 0.36]) gold.add(block(0.09, 0.1, 0.09, 0.03), compose([x, 0.68, -0.12]));
  return { gold, silver, antique, plate: face(circle(1, 64), 0.59, -0.085, -1) };
}

// ---------------------------------------------------------------------------
// The box. Its floor is y = 0 and it opens toward +z.
// ---------------------------------------------------------------------------

/** From one place to the next. */
const SPACING = 2.2;
const WALL = 0.34;
export const BOX_HEIGHT = 1.6;
const CUSHION = 1.22;
const LID_HEIGHT = 0.55;

export interface BoxPart {
  wood: Shape;
  gold: Shape;
  velvet: Shape;
}

export interface BoxModel {
  box: BoxPart;
  /** Closed, with its hinge along x at the origin. */
  lid: BoxPart;
  /** The title plate on the front. */
  plaque: Shape;
  /** Where the badges lie. */
  homes: Vec3[];
  width: number;
  depth: number;
}

const part = (): BoxPart => ({ wood: new Shape(), gold: new Shape(), velvet: new Shape() });
const turned = (p: Vec3, axis: Vec3, angle: number) => compose(p, rotation(axis, angle) as Quat);
const X: Vec3 = [1, 0, 0];

export function badgeBox(cols: number, rows: number): BoxModel {
  const iw = cols * SPACING + 0.5;
  const id = rows * SPACING + 0.5;
  const width = iw + 2 * WALL;
  const depth = id + 2 * WALL;
  const box = part();
  const lid = part();

  const homes: Vec3[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) homes.push([(c - (cols - 1) / 2) * SPACING, CUSHION - 0.1, (r - (rows - 1) / 2) * SPACING]);
  }

  // Walls: four rounded planks. Used for the box and, shallower, for its lid.
  const walls = (to: Shape, h: number, y: number) => {
    for (const s of [-1, 1]) {
      to.add(block(width, h, WALL, 0.07), compose([0, y + h / 2, (s * (depth - WALL)) / 2]));
      to.add(block(WALL, h, depth, 0.07), compose([(s * (width - WALL)) / 2, y + h / 2, 0]));
    }
  };
  // Gold on a corner: a skin around it, and a cap on its top edge.
  const corners = (to: Shape, h: number, y: number, cap: number) => {
    const leg = 0.95;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = (sx * width) / 2;
        const cz = (sz * depth) / 2;
        to.add(block(leg, h, 0.07, 0.03), compose([cx - sx * (leg / 2 - 0.04), y + h / 2, cz]));
        to.add(block(0.07, h, leg, 0.03), compose([cx, y + h / 2, cz - sz * (leg / 2 - 0.04)]));
        to.add(block(leg, 0.06, WALL + 0.03, 0.025), compose([cx - sx * (leg / 2 - 0.04), cap, cz - sz * (WALL / 2 - 0.02)]));
        to.add(block(WALL + 0.03, 0.06, leg, 0.025), compose([cx - sx * (WALL / 2 - 0.02), cap, cz - sz * (leg / 2 - 0.04)]));
        for (const k of [0.2, 0.75]) {
          to.add(sphere(0.045, 8), compose([cx - sx * k, y + h / 2, cz + sz * 0.035]));
          to.add(sphere(0.045, 8), compose([cx + sx * 0.035, y + h / 2, cz - sz * k]));
        }
      }
    }
  };
  // A gold line let into a flat edge.
  const inlay = (to: Shape, y: number, inset: number) => {
    const w = width - 2 * inset;
    const d = depth - 2 * inset;
    for (const s of [-1, 1]) {
      to.add(block(w, 0.03, 0.045, 0.012), compose([0, y, (s * d) / 2]));
      to.add(block(0.045, 0.03, d, 0.012), compose([(s * w) / 2, y, 0]));
    }
  };

  walls(box.wood, BOX_HEIGHT, 0);
  box.wood.add(block(width - 0.1, 0.3, depth - 0.1, 0.05), compose([0, 0.15, 0]));
  inlay(box.gold, BOX_HEIGHT, WALL / 2);
  corners(box.gold, BOX_HEIGHT - 0.04, 0.02, BOX_HEIGHT);
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) box.gold.add(sphere(0.24, 16), compose([s * (width / 2 - 0.5), -0.1, z * (depth / 2 - 0.5)]));
    // Hinges.
    box.gold.add(lathe([[0.09, -0.5], [0.09, 0.5]], 16), turned([s * width * 0.28, BOX_HEIGHT, -depth / 2 - 0.03], [0, 0, 1], Math.PI / 2));
  }

  // The cushion: soft edges, and a hollow with a raised lip for every badge.
  const hollow = (x: number, z: number): [number, number] => {
    const edge = Math.min(iw / 2 - Math.abs(x), id / 2 - Math.abs(z));
    const cx = Math.min(cols - 1, Math.max(0, Math.round(x / SPACING + (cols - 1) / 2)));
    const cz = Math.min(rows - 1, Math.max(0, Math.round(z / SPACING + (rows - 1) / 2)));
    const r = Math.hypot(x - (cx - (cols - 1) / 2) * SPACING, z - (cz - (rows - 1) / 2) * SPACING);
    const dip = 1 - smooth(0.74, 1, r);
    // Between four badges the velvet is drawn in by a gold stud.
    const tx = Math.abs(x / SPACING + cols / 2 - Math.round(x / SPACING + cols / 2));
    const tz = Math.abs(z / SPACING + rows / 2 - Math.round(z / SPACING + rows / 2));
    const inside = Math.abs(x) < iw / 2 - 0.7 && Math.abs(z) < id / 2 - 0.7;
    const tuck = inside ? Math.exp(-(((Math.hypot(tx, tz) * SPACING) / 0.22) ** 2)) : 0;
    const rolled = 1 - smooth(0, 0.45, edge);
    return [-0.4 * rolled ** 2 - 0.26 * dip + 0.07 * Math.exp(-(((r - 1.06) / 0.1) ** 2)) - 0.16 * tuck, (1 - 0.6 * rolled) * (1 - 0.42 * dip) * (1 - 0.5 * tuck)];
  };
  box.velvet.add(
    cushion(iw, id, cols * 44, rows * 44, (x, y) => hollow(x, -y)),
    turned([0, CUSHION, 0], X, -Math.PI / 2),
  );
  for (const [x, , z] of homes) box.gold.add(ring(0.99, 0.034, 64), compose([x, CUSHION + 0.012, z]));
  for (let c = 1; c < cols; c++) {
    for (let r = 1; r < rows; r++) box.gold.add(sphere(0.085, 12), compose([(c - cols / 2) * SPACING, CUSHION - 0.1, (r - rows / 2) * SPACING]));
  }
  box.gold.add(cord(iw - 0.14, id - 0.14, 0.18, 0.075), compose([0, CUSHION + 0.02, 0]));

  // A title plate on the front.
  const front = depth / 2;
  box.gold.add(block(2.9, 0.62, 0.07, 0.03), compose([0, 0.72, front + 0.02]));
  for (const s of [-1, 1]) box.gold.add(sphere(0.045, 8), compose([s * 1.36, 0.72, front + 0.06]));
  const plaque = new Shape().add(sheet(2.6, 0.5), compose([0, 0.72, front + 0.058]));
  box.gold.add(block(0.5, 0.2, 0.09, 0.04), compose([0, BOX_HEIGHT - 0.16, front + 0.03]));

  // The lid, around its hinge (which is the box's top back edge).
  const centre: Vec3 = [0, 0, depth / 2];
  const l = part();
  walls(l.wood, LID_HEIGHT, 0.03);
  l.wood.add(block(width, 0.16, depth, 0.07), compose([0, LID_HEIGHT - 0.02, 0]));
  inlay(l.gold, 0.03, WALL / 2);
  inlay(l.gold, LID_HEIGHT + 0.06, 0.45);
  corners(l.gold, LID_HEIGHT - 0.02, 0.05, LID_HEIGHT + 0.06);
  // The clasp, hanging over the front edge.
  l.gold.add(block(0.36, 0.42, 0.08, 0.035), compose([0, 0.02, depth / 2 + 0.06]));
  l.gold.add(sphere(0.07, 10), compose([0, -0.06, depth / 2 + 0.12]));

  // Quilted velvet inside: diamonds, studded where the stitches cross.
  const quilt = 0.92;
  const top = LID_HEIGHT - 0.12;
  const lw = iw + 0.02;
  const ld = id + 0.02;
  l.velvet.add(
    cushion(lw, ld, Math.round(lw * 14), Math.round(ld * 14), (x, y) => {
      const u = Math.abs(Math.sin(((x + y) / quilt / 2) * Math.PI));
      const v = Math.abs(Math.sin(((x - y) / quilt / 2) * Math.PI));
      const puff = Math.sqrt(u * v);
      return [0.2 * puff, 0.45 + 0.55 * Math.min(1, puff * 1.6)];
    }),
    turned([0, top, 0], X, Math.PI / 2),
  );
  for (let a = -20; a <= 20; a++) {
    for (let b = -20; b <= 20; b++) {
      const x = (a + b) * quilt;
      const z = (a - b) * quilt;
      if (Math.abs(x) < lw / 2 - 0.2 && Math.abs(z) < ld / 2 - 0.2) l.gold.add(sphere(0.06, 8), compose([x, top - 0.03, z]));
    }
  }
  l.gold.add(cord(lw - 0.1, ld - 0.1, 0.12, 0.06), compose([0, top - 0.15, 0]));
  // A crown in the quilted velvet, and a larger one on the lid.
  l.gold.add(crown(), compose([0, top - 0.24, -depth / 2 + 2.5], rotation(X, Math.PI / 2), 1.25));
  l.gold.add(crown(), compose([0, LID_HEIGHT + 0.06, 0], rotation(X, -Math.PI / 2), 1.9));
  for (const k of ["wood", "gold", "velvet"] as const) lid[k].add(l[k], compose(centre));

  return { box, lid, plaque, homes, width, depth };
}

/** A crown in relief, facing +z. */
function crown(): Shape {
  const s = new Shape();
  const outline: Vec2[] = [[-0.52, -0.12], [0.52, -0.12], [0.7, 0.56], [0.35, 0.3], [0, 0.78], [-0.35, 0.3], [-0.7, 0.56]];
  const steps: Vec2[] = [[1, 0], [1, 0.06], [0.97, 0.1], [0.92, 0.12]];
  s.add(raise(roundOff(outline, 0.04, 3), steps, true));
  for (const [x, y] of [[0.7, 0.6], [0, 0.84], [-0.7, 0.6]]) s.add(sphere(0.085, 12), compose([x, y, 0.06]));
  s.add(block(1.16, 0.2, 0.16, 0.05), compose([0, -0.2, 0.07]));
  for (let i = -2; i <= 2; i++) s.add(sphere(0.06, 10), compose([i * 0.22, -0.2, 0.15]));
  return s;
}

/** How far the lid leans back when open. */
export const LID_OPEN = -1.92;

/** The corners of the box and (to a part of its height) its open lid, for fitting it in view. */
export function boxCorners({ width, depth }: BoxModel, lidShown: number): Vec3[] {
  const points: Vec3[] = [];
  for (const x of [-width / 2 - 0.1, width / 2 + 0.1]) {
    for (const z of [-depth / 2, depth / 2]) points.push([x, -0.3, z], [x, BOX_HEIGHT + 0.1, z]);
    const far = depth * lidShown;
    points.push([x, BOX_HEIGHT - Math.sin(LID_OPEN) * far, -depth / 2 + Math.cos(LID_OPEN) * far]);
  }
  return points;
}
