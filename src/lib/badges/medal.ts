// The metal badges: their shapes, and each set's icon struck into its star.

import { compose, smooth, type Mat4, type Vec3 } from "@/lib/webgl/math";
import { EMBLEM, HAMMERED, type Draw, type Material, type Mesh, type Renderer } from "@/lib/webgl/renderer";
import { block, circle, face, facets, lathe, raise, ring, roundOff, Shape, sphere, star } from "@/lib/webgl/shapes";
import { enamelFor, type BadgeSet } from "./model";

/** Where the icon's field lies on the star, how wide it is, and how far the icon stands out. */
const ICON_Z = 0.23;
const ICON_WIDTH = 0.86;
const ICON_HEIGHT = 0.055;
/** Its picture's size, and how much of that the icon may reach across. */
const PIXELS = 512;
const FILL = 0.92;

// ---------------------------------------------------------------------------
// The Master Set Star. Faces +z, one unit from middle to tip.
// ---------------------------------------------------------------------------

interface BadgeModel {
  gold: Shape;
  silver: Shape;
  /** The sunken, hammered field the star stands on. */
  antique: Shape;
  /** The engraved plate on the back. */
  plate: Shape;
}

/** With `framed`, the star's middle is a round gold frame for a set's icon. */
function masterSetStar(framed: boolean): BadgeModel {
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
  gold.add(facets(gem, 0.17, framed ? ICON_Z - 0.02 : 0.4));
  if (framed) {
    gold.add(lathe([[0.475, 0.1], [0.475, 0.265], [0.46, 0.285], [0.43, 0.285], [0.415, 0.265], [0.415, ICON_Z - 0.02]], 64, "z", 0.6));
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      gold.add(bead, compose([Math.cos(a) * 0.445, Math.sin(a) * 0.445, 0.285], undefined, 0.8));
    }
  }

  // The back: a gold cover, a pin, and an engraved plate.
  gold.add(lathe([[0, -0.075], [0.79, -0.075]], 48, "z"));
  gold.add(ring(0.6, 0.02, 64, "z"), compose([0, 0, -0.08]));
  gold.add(block(0.8, 0.035, 0.035, 0.015), compose([0, 0.68, -0.14]));
  for (const x of [-0.36, 0.36]) gold.add(block(0.09, 0.1, 0.09, 0.03), compose([x, 0.68, -0.12]));
  return { gold, silver, antique, plate: face(circle(1, 64), 0.59, -0.085, -1) };
}

// ---------------------------------------------------------------------------
// A set's icon, in relief
// ---------------------------------------------------------------------------

interface Icon {
  /** Its slopes (red, green), and what it's made of (blue): field, gold, then silver. */
  picture: HTMLCanvasElement;
  heights: Float32Array;
  /** The badge's enamel, as light. */
  enamel: Vec3;
}

const icons = new Map<string, Promise<Icon>>();

/** A set's icon, ready to strike; remembered. */
function loadIcon(set: BadgeSet): Promise<Icon> {
  let icon = icons.get(set.id);
  if (!icon) icons.set(set.id, (icon = makeIcon(set)));
  return icon;
}

async function makeIcon(set: BadgeSet): Promise<Icon> {
  const canvas = square(PIXELS);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No canvas.");
  let drawn = drawOwn(ctx, set);
  if (!drawn && set.symbolUrl) {
    try {
      drawn = drawFitted(ctx, await loadImage(set.symbolUrl));
    } catch {
      // Not reachable: the set's letters do instead.
      ctx.clearRect(0, 0, PIXELS, PIXELS);
    }
  }
  if (!drawn) drawLetters(ctx, set.label);

  const n = PIXELS;
  const pixels = ctx.getImageData(0, 0, n, n);
  const { data } = pixels;
  const solid = new Float32Array(n * n);
  const light = new Float32Array(n * n);
  // The icon's own colour, if it has one.
  let [red, green, blue, weight, area] = [0, 0, 0, 0, 0];
  for (let i = 0; i < n * n; i++) {
    const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3] / 255];
    // Small icons are drawn larger than they are: sharpen their soft edges.
    solid[i] = smooth(0.2, 0.8, a);
    light[i] = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    const most = Math.max(r, g, b);
    const vivid = most > 60 ? (most - Math.min(r, g, b)) / most : 0;
    area += a;
    if (vivid > 0.35) {
      const w = vivid * a;
      red += r * w;
      green += g * w;
      blue += b * w;
      weight += w;
    }
  }
  const enamel = weight > area * 0.12 ? jewel(red / weight, green / weight, blue / weight) : hex(enamelFor(set.id));

  // Dark parts stand tallest; a white edge is a step lower. Rounded like a struck coin.
  const heights = blur(blur(solid.map((a, i) => a * (1 - 0.45 * light[i])), n), n);
  const steep = (ICON_HEIGHT / ICON_WIDTH) * n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const at = (dx: number, dy: number) => heights[Math.min(n - 1, Math.max(0, y + dy)) * n + Math.min(n - 1, Math.max(0, x + dx))];
      const nx = ((at(-1, 0) - at(1, 0)) / 2) * steep;
      const ny = ((at(0, 1) - at(0, -1)) / 2) * steep;
      const l = Math.hypot(nx, ny, 1);
      data[i * 4] = 127.5 + (nx / l) * 127.5;
      data[i * 4 + 1] = 127.5 + (ny / l) * 127.5;
      data[i * 4 + 2] = solid[i] * (0.5 + 0.5 * light[i]) * 255;
      data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return { picture: canvas, heights, enamel };
}

/** A round sheet, raised where the icon is. */
function relief({ heights }: Icon): Shape {
  const s = new Shape();
  const grid = 160;
  for (let j = 0; j <= grid; j++) {
    for (let i = 0; i <= grid; i++) {
      const px = Math.min(PIXELS - 1, Math.round((i / grid) * PIXELS));
      const py = Math.min(PIXELS - 1, Math.round((1 - j / grid) * PIXELS));
      const z = ICON_Z + heights[py * PIXELS + px] * ICON_HEIGHT;
      s.point([(i / grid - 0.5) * ICON_WIDTH, (j / grid - 0.5) * ICON_WIDTH, z], [0, 0, 1], i / grid, 1 - j / grid);
    }
  }
  const row = grid + 1;
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      if (Math.hypot((i + 0.5) / grid - 0.5, (j + 0.5) / grid - 0.5) < 0.5) s.quad(j * row + i, j * row + i + 1, (j + 1) * row + i + 1, (j + 1) * row + i);
    }
  }
  return s;
}

function square(size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((done, failed) => {
    const image = new Image();
    // Its pixels are read, which needs the other site's leave.
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => failed(new Error("Image failed to load."));
    image.src = src;
  });
}

/** Draws a picture as large as fits, without its empty edges; false if there's nothing in it. */
function drawFitted(ctx: CanvasRenderingContext2D, image: HTMLImageElement): boolean {
  const look = square(PIXELS).getContext("2d", { willReadFrequently: true });
  const long = Math.max(image.naturalWidth, image.naturalHeight);
  if (!look || !long) return false;
  const shrink = Math.min(1, PIXELS / long);
  look.drawImage(image, 0, 0, image.naturalWidth * shrink, image.naturalHeight * shrink);
  const { data } = look.getImageData(0, 0, PIXELS, PIXELS);
  let [x0, y0, x1, y1] = [PIXELS, PIXELS, -1, -1];
  for (let y = 0; y < PIXELS; y++) {
    for (let x = 0; x < PIXELS; x++) {
      if (data[(y * PIXELS + x) * 4 + 3] < 24) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < x0 + 2 || y1 < y0 + 2) return false;
  const w = (x1 - x0 + 1) / shrink;
  const h = (y1 - y0 + 1) / shrink;
  // As large as its diagonal allows in the round field.
  const k = (PIXELS * FILL) / Math.hypot(w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x0 / shrink, y0 / shrink, w, h, (PIXELS - w * k) / 2, (PIXELS - h * k) / 2, w * k, h * k);
  return true;
}

/** Icons drawn here rather than taken from a picture; false for every other set. */
function drawOwn(ctx: CanvasRenderingContext2D, set: BadgeSet): boolean {
  const mid = PIXELS / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (set.id === "en:sv03.5") {
    // 151: its number between two sprays of stars.
    ctx.fillStyle = "#c2185b";
    ctx.font = "900 218px Georgia, 'Times New Roman', serif";
    ctx.fillText("151", mid, mid + 4, PIXELS * 0.76);
    const spark = (angle: number, size: number) => {
      const x = mid + Math.cos(angle) * 172;
      const y = mid + Math.sin(angle) * 172;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? size * 0.36 : size;
        const a = (i * Math.PI) / 4;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.fill();
    };
    for (const up of [-1, 1]) {
      spark((up * Math.PI) / 2, 46);
      for (const side of [-1, 1]) {
        spark(up * (Math.PI / 2 + side * 0.42), 30);
        spark(up * (Math.PI / 2 + side * 0.72), 19);
      }
    }
    return true;
  }
  // These sets' icons are small plates with the set's letters: make them crisp.
  if (/^en:(sv|me)\d/.test(set.id) && /^[A-Z]{3}$/.test(set.label)) {
    const [w, h] = [PIXELS * 0.74, PIXELS * 0.36];
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(mid - w / 2, mid - h / 2, w, h, 34);
    ctx.roundRect(mid - w / 2 + 13, mid - h / 2 + 13, w - 26, h - 26, 24);
    ctx.fill("evenodd");
    ctx.font = "900 136px Arial, Helvetica, sans-serif";
    ctx.fillText(set.label, mid, mid + 8, w - 70);
    return true;
  }
  return false;
}

function drawLetters(ctx: CanvasRenderingContext2D, letters: string) {
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${letters.length > 2 ? 148 : 220}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(letters, PIXELS / 2, PIXELS / 2 + 8, PIXELS * 0.76);
}

/** Softens, over two pixels each way. */
function blur(from: Float32Array, n: number): Float32Array {
  const pass = (a: Float32Array, step: number) =>
    a.map((_, i) => {
      let sum = 0;
      for (let k = -2; k <= 2; k++) sum += a[i + k * step] ?? 0;
      return sum / 5;
    });
  return pass(pass(from, 1), n);
}

const linear = (c: number) => (c / 255) ** 2.2;

function hex(color: string): Vec3 {
  const n = parseInt(color.slice(1), 16);
  return [linear(n >> 16), linear((n >> 8) & 255), linear(n & 255)];
}

/** A colour as deep, clear enamel. */
function jewel(r: number, g: number, b: number): Vec3 {
  const most = Math.max(r, g, b);
  const least = Math.min(r, g, b) * 0.8;
  const deep = (c: number) => linear(((c - least) / (most - least)) * 175);
  return [deep(r), deep(g), deep(b)];
}

// ---------------------------------------------------------------------------
// Drawing them
// ---------------------------------------------------------------------------

const GOLD: Material = { color: [1, 0.7, 0.28], metal: 1, rough: 0.16 };
const SILVER: Material = { color: [0.9, 0.91, 0.94], metal: 1, rough: 0.2 };
const ANTIQUE: Material = { color: [0.34, 0.15, 0.045], metal: 1, rough: 0.42, kind: HAMMERED };

type StarMeshes = Record<keyof BadgeModel, Mesh>;

/** Makes badges for one renderer. */
export class Medals {
  private plain: StarMeshes;
  private framed: StarMeshes;
  private struck = new Map<string, { mesh: Mesh; icon: Material; enamel: Material }>();
  private asked = new Set<string>();

  constructor(private renderer: Renderer) {
    const meshes = (m: BadgeModel): StarMeshes => ({
      gold: renderer.mesh(m.gold),
      silver: renderer.mesh(m.silver),
      antique: renderer.mesh(m.antique),
      plate: renderer.mesh(m.plate),
    });
    this.plain = meshes(masterSetStar(false));
    this.framed = meshes(masterSetStar(true));
  }

  /** Strikes a set's icon; until that's done, its badge is a plain star. True if there's something new to draw. */
  async prepare(set: BadgeSet): Promise<boolean> {
    if (this.asked.has(set.id)) return false;
    this.asked.add(set.id);
    const icon = await loadIcon(set);
    const [r, g, b] = icon.enamel;
    this.struck.set(set.id, {
      mesh: this.renderer.mesh(relief(icon)),
      icon: { color: icon.enamel, metal: 0.85, rough: 0.2, kind: EMBLEM, texture: this.renderer.texture(icon.picture) },
      enamel: { color: [r * 1.5 + 0.02, g * 1.5 + 0.02, b * 1.5 + 0.02], metal: 0.9, rough: 0.24, coat: 0.9 },
    });
    return true;
  }

  /** A badge's parts; `plate` is what's engraved on its back. */
  parts(set: BadgeSet | null, at: Mat4, plate: Material = GOLD): Draw[] {
    const struck = set ? this.struck.get(set.id) : undefined;
    const m = struck ? this.framed : this.plain;
    const draws: Draw[] = [
      { mesh: m.gold, material: GOLD, at },
      { mesh: m.silver, material: struck?.enamel ?? SILVER, at },
      { mesh: m.antique, material: ANTIQUE, at },
      { mesh: m.plate, material: plate, at },
    ];
    if (struck) draws.push({ mesh: struck.mesh, material: struck.icon, at });
    return draws;
  }
}
