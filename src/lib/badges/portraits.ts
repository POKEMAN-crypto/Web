// Pictures of the metal badges, for places where they're small and still.

import { basisOf, compose, mul, multiply, multiplyQuat, norm, perspective, rotation, viewMatrix } from "@/lib/webgl/math";
import { Renderer } from "@/lib/webgl/renderer";
import { Medals } from "./medal";
import type { BadgeSet } from "./model";

const SIZE = 224;
/** How long to keep the workshop open for more, in ms. */
const LINGER = 4000;

const taken = new Map<string, Promise<string>>();
let studio: { canvas: HTMLCanvasElement; renderer: Renderer; medals: Medals } | null = null;
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;
let closing: ReturnType<typeof setTimeout> | undefined;

/** A picture's address, remembered for as long as the page is open. Fails where WebGL2 is missing. */
export function badgePortrait(set: BadgeSet | null): Promise<string> {
  const key = set?.id ?? "";
  let portrait = taken.get(key);
  if (!portrait) {
    waiting++;
    clearTimeout(closing);
    portrait = queue
      .then(() => take(set))
      .finally(() => {
        if (--waiting === 0) closing = setTimeout(close, LINGER);
      });
    queue = portrait.catch(() => {});
    taken.set(key, portrait);
  }
  return portrait;
}

function close() {
  studio?.renderer.stop();
  studio = null;
}

async function take(set: BadgeSet | null): Promise<string> {
  if (!studio) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const renderer = new Renderer(canvas, [-0.5, 1.15, 0.62], 2, 512);
    studio = { canvas, renderer, medals: new Medals(renderer) };
  }
  const { canvas, renderer, medals } = studio;
  // Without its icon it's a plain star, which will do.
  if (set) await medals.prepare(set).catch(() => false);

  // From above and before it, where the studio's lights are best.
  const from = norm([0, 0.7, 0.72]);
  const eye = mul(from, 7);
  const basis = basisOf(mul(from, -1));
  const toward = rotation([1, 0, 0], -Math.asin(from[1]));
  const turned = multiplyQuat(toward, multiplyQuat(rotation([0, 1, 0], -0.2), rotation([1, 0, 0], 0.12)));
  renderer.draw({
    camera: multiply(perspective(1.13 / 7, 1, 3, 12), viewMatrix(eye, basis)),
    eye,
    lamp: [0, 5, 0],
    lampPower: 0,
    // A little low: the star reaches further up than down.
    draws: medals.parts(set, compose(mul(basis.up, -0.08), turned)),
    veil: 0,
    held: [],
  });
  return new Promise((done, failed) => {
    canvas.toBlob((blob) => (blob ? done(URL.createObjectURL(blob)) : failed(new Error("No picture."))));
  });
}
