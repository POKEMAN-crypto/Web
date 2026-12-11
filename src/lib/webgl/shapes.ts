// Builds solid shapes as triangles. Each point carries its position, normal,
// texture place and how open it is to the light (1 = fully).

import { compose, type Mat4, type Vec3 } from "./math";

export type Vec2 = [number, number];

/** Numbers per point: position (3), normal (3), texture (2), openness (1). */
export const STRIDE = 9;

export class Shape {
  readonly points: number[] = [];
  readonly triangles: number[] = [];

  point(p: Vec3, n: Vec3, u = 0, v = 0, open = 1): number {
    const l = Math.hypot(...n) || 1;
    this.points.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, u, v, open);
    return this.points.length / STRIDE - 1;
  }

  quad(a: number, b: number, c: number, d: number) {
    this.triangles.push(a, b, c, a, c, d);
  }

  /** Puts another shape into this one, moved by a matrix (rotation and uniform scale only). */
  add(other: Shape, m: Mat4 = compose([0, 0, 0])): this {
    const first = this.points.length / STRIDE;
    const p = other.points;
    const turn = (x: number, y: number, z: number): Vec3 => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
    for (let i = 0; i < p.length; i += STRIDE) {
      const at = turn(p[i], p[i + 1], p[i + 2]);
      this.point([at[0] + m[12], at[1] + m[13], at[2] + m[14]], turn(p[i + 3], p[i + 4], p[i + 5]), p[i + 6], p[i + 7], p[i + 8]);
    }
    for (const t of other.triangles) this.triangles.push(first + t);
    return this;
  }
}

/** Normals for both ends of each stretch of a profile, blended where it bends gently. */
function profileNormals(profile: readonly Vec2[], soft: number): [Vec2, Vec2][] {
  const flat = profile.slice(1).map(([r, h], i): Vec2 => {
    const dr = r - profile[i][0];
    const dh = h - profile[i][1];
    const l = Math.hypot(dr, dh) || 1;
    return [dh / l, -dr / l];
  });
  const meet = (a: Vec2, b: Vec2 | undefined): Vec2 => (b && a[0] * b[0] + a[1] * b[1] > soft ? [a[0] + b[0], a[1] + b[1]] : a);
  return flat.map((n, i) => [meet(n, flat[i - 1]), meet(n, flat[i + 1])]);
}

/** Spins a profile of [radius, height] points around the y or z axis. Going up the outside faces outward. */
export function lathe(profile: readonly Vec2[], segments: number, axis: "y" | "z" = "y", soft = 0.5): Shape {
  const s = new Shape();
  const place = (r: number, h: number, a: number): Vec3 => (axis === "y" ? [Math.cos(a) * r, h, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, h]);
  profileNormals(profile, soft).forEach(([n0, n1], j) => {
    let before: [number, number] | null = null;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const now: [number, number] = [s.point(place(...profile[j], a), place(...n0, a)), s.point(place(...profile[j + 1], a), place(...n1, a))];
      if (before) s.quad(before[0], now[0], now[1], before[1]);
      before = now;
    }
  });
  return s;
}

export function sphere(r: number, segments = 12): Shape {
  const half = Math.ceil(segments / 2);
  const profile = Array.from({ length: half + 1 }, (_, i): Vec2 => {
    const a = -Math.PI / 2 + (i / half) * Math.PI;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  return lathe(profile, segments, "y", -1);
}

/** A ring lying around an axis. */
export function ring(radius: number, thick: number, segments = 64, axis: "y" | "z" = "y", sides = 10): Shape {
  const profile = Array.from({ length: sides + 1 }, (_, i): Vec2 => {
    const a = (i / sides) * Math.PI * 2;
    return [radius + Math.cos(a) * thick, Math.sin(a) * thick];
  });
  return lathe(profile, segments, axis, -1);
}

/** Softens the corners of an outline. */
export function roundOff(outline: readonly Vec2[], by: number, steps = 4): Vec2[] {
  const n = outline.length;
  return outline.flatMap((p, i) => {
    const toward = (q: Vec2): Vec2 => {
      const t = Math.min(0.45, by / Math.hypot(q[0] - p[0], q[1] - p[1]));
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    };
    const a = toward(outline[(i + n - 1) % n]);
    const b = toward(outline[(i + 1) % n]);
    return Array.from({ length: steps + 1 }, (_, k): Vec2 => {
      const t = k / steps;
      const at = (d: 0 | 1) => (1 - t) ** 2 * a[d] + 2 * t * (1 - t) * p[d] + t * t * b[d];
      return [at(0), at(1)];
    });
  });
}

/**
 * Builds up an outline (counterclockwise, around the origin) in z through
 * [size, z] steps, like a coin's edge. All of it must be visible from the middle.
 */
export function raise(outline: readonly Vec2[], steps: readonly Vec2[], lid: boolean): Shape {
  const s = new Shape();
  const n = outline.length;
  const edges = outline.map((p, i): Vec2 => {
    const q = outline[(i + 1) % n];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[1] - p[1]) / l, (p[0] - q[0]) / l];
  });
  const meet = (a: Vec2, b: Vec2): Vec2 => {
    if (a[0] * b[0] + a[1] * b[1] <= 0.6) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  // How far the edges are from the middle, to turn sizes into distances.
  const reach = Math.max(0.1, Math.abs(outline[0][0] * edges[0][0] + outline[0][1] * edges[0][1]));
  const normals = profileNormals(steps.map(([k, z]): Vec2 => [k * reach, z]), 0.4);
  for (let i = 0; i < n; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % n];
    const np = meet(edges[i], edges[(i + n - 1) % n]);
    const nq = meet(edges[i], edges[(i + 1) % n]);
    normals.forEach(([n0, n1], j) => {
      const [k0, z0] = steps[j];
      const [k1, z1] = steps[j + 1];
      s.quad(
        s.point([p[0] * k0, p[1] * k0, z0], [np[0] * n0[0], np[1] * n0[0], n0[1]]),
        s.point([q[0] * k0, q[1] * k0, z0], [nq[0] * n0[0], nq[1] * n0[0], n0[1]]),
        s.point([q[0] * k1, q[1] * k1, z1], [nq[0] * n1[0], nq[1] * n1[0], n1[1]]),
        s.point([p[0] * k1, p[1] * k1, z1], [np[0] * n1[0], np[1] * n1[0], n1[1]]),
      );
    });
  }
  if (lid) s.add(face(outline, ...steps[steps.length - 1]));
  return s;
}

/** A flat outline facing +z (or, with up -1, -z). */
export function face(outline: readonly Vec2[], size: number, z: number, up = 1): Shape {
  const s = new Shape();
  const middle = s.point([0, 0, z], [0, 0, up], 0.5, 0.5);
  const around = outline.map(([x, y]) => s.point([x * size, y * size, z], [0, 0, up], 0.5 + (x * up) / 2, 0.5 - y / 2));
  around.forEach((p, i) => s.triangles.push(middle, p, around[(i + 1) % around.length]));
  return s;
}

/** A cut gem's top: flat facets from an outline up to a point. */
export function facets(outline: readonly Vec2[], z: number, peak: number): Shape {
  const s = new Shape();
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const h = peak - z;
    const n: Vec3 = [(q[1] - p[1]) * h, (p[0] - q[0]) * h, p[0] * q[1] - p[1] * q[0]];
    s.triangles.push(s.point([p[0], p[1], z], n), s.point([q[0], q[1], z], n), s.point([0, 0, peak], n));
  });
  return s;
}

export function star(tip: number, notch: number): Vec2[] {
  return Array.from({ length: 10 }, (_, i): Vec2 => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? notch : tip;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

export function circle(r: number, segments = 48): Vec2[] {
  return Array.from({ length: segments }, (_, i): Vec2 => [Math.cos((i / segments) * Math.PI * 2) * r, Math.sin((i / segments) * Math.PI * 2) * r]);
}

/** A flat sheet facing +z, with the texture upright on it. */
export function sheet(w: number, h: number): Shape {
  const s = new Shape();
  const at = (x: number, y: number) => s.point([x * w, y * h, 0], [0, 0, 1], x + 0.5, 0.5 - y);
  s.quad(at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5));
  return s;
}

/** A box with rounded edges, around the origin. */
export function block(w: number, h: number, d: number, r: number): Shape {
  const s = new Shape();
  const size: Vec3 = [w / 2, h / 2, d / 2];
  const ticks = (half: number) => {
    const edge = [0, 1 / 3, 2 / 3, 1].map((t) => -half + r * t);
    return [...edge, ...edge.map((t) => -t).reverse()];
  };
  for (const axis of [0, 1, 2] as const) {
    const ua = ((axis + 1) % 3) as 0 | 1 | 2;
    const va = ((axis + 2) % 3) as 0 | 1 | 2;
    const us = ticks(size[ua]);
    const vs = ticks(size[va]);
    for (const side of [-1, 1]) {
      const grid = us.map((u) =>
        vs.map((v) => {
          const p: Vec3 = [0, 0, 0];
          p[axis] = side * size[axis];
          p[ua] = u;
          p[va] = v;
          const inner = p.map((c, i) => Math.min(size[i] - r, Math.max(r - size[i], c)));
          const n = p.map((c, i) => c - inner[i]);
          const l = Math.hypot(...n) || 1;
          const on = (i: number) => inner[i] + (n[i] / l) * r;
          return s.point([on(0), on(1), on(2)], [n[0], n[1], n[2]]);
        }),
      );
      for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) s.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
    }
  }
  return s;
}

/** A soft surface facing +z, w × d around the origin, whose height and openness a function gives. */
export function cushion(w: number, d: number, nx: number, ny: number, at: (x: number, y: number) => [height: number, open: number]): Shape {
  const s = new Shape();
  const e = 0.01;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * w;
      const y = (j / ny - 0.5) * d;
      const [z, open] = at(x, y);
      s.point([x, y, z], [(at(x - e, y)[0] - at(x + e, y)[0]) / (2 * e), (at(x, y - e)[0] - at(x, y + e)[0]) / (2 * e), 1], x, y, open);
    }
  }
  const row = nx + 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) s.quad(j * row + i, j * row + i + 1, (j + 1) * row + i + 1, (j + 1) * row + i);
  return s;
}

/** A twisted cord lying flat (y = 0) around a rounded rectangle. */
export function cord(w: number, d: number, corner: number, thick: number): Shape {
  const s = new Shape();
  const x = w / 2 - corner;
  const z = d / 2 - corner;
  const corners: Vec2[] = [[x, z], [-x, z], [-x, -z], [x, -z]];
  const path: { p: Vec2; n: Vec2 }[] = [];
  corners.forEach(([cx, cz], k) => {
    const out = (a: number): Vec2 => [Math.cos(a), Math.sin(a)];
    for (let t = 0; t <= 8; t++) {
      const n = out((k + t / 8) * (Math.PI / 2));
      path.push({ p: [cx + n[0] * corner, cz + n[1] * corner], n });
    }
    const n = out((k + 1) * (Math.PI / 2));
    const [nx, nz] = corners[(k + 1) % 4];
    const steps = Math.ceil(Math.hypot(nx - cx, nz - cz) / (thick * 0.8));
    for (let t = 1; t < steps; t++) path.push({ p: [cx + ((nx - cx) * t) / steps + n[0] * corner, cz + ((nz - cz) * t) / steps + n[1] * corner], n });
  });
  const sides = 6;
  for (const strand of [0, Math.PI]) {
    let run = 0;
    const rings = path.map(({ p, n }, i) => {
      const prev = path[Math.max(0, i - 1)].p;
      run += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      const a = (run / (thick * 7)) * Math.PI * 2 + strand;
      const o = Math.cos(a) * thick * 0.55;
      const up = Math.sin(a) * thick * 0.55;
      return Array.from({ length: sides }, (_, k) => {
        const c = Math.cos((k / sides) * Math.PI * 2);
        const e = Math.sin((k / sides) * Math.PI * 2);
        const off = o + c * thick * 0.6;
        return s.point([p[0] + n[0] * off, up + e * thick * 0.6, p[1] + n[1] * off], [n[0] * c, e, n[1] * c]);
      });
    });
    rings.forEach((r, i) => {
      const next = rings[(i + 1) % rings.length];
      for (let k = 0; k < sides; k++) s.quad(r[k], next[k], next[(k + 1) % sides], r[(k + 1) % sides]);
    });
  }
  return s;
}
