import { pause } from "./riffle";

/** A page being turned by hand (a button, an arrow key, a drag or a swipe). Several can be in the air at once. */
export interface Turn {
  id: number;
  /** The page between units a and a + 1. */
  a: number;
  /** Where it starts: 0 shows unit a, 1 shows unit a + 1. */
  from: 0 | 1;
  /** Where it's going; null while the pointer holds it. */
  goal: 0 | 1 | null;
  /** Done, but others are still in the air or the still pages have yet to take over. */
  landed: boolean;
}

const SHADE = 0.45;

/** The sheet between units a and a + 1 lies just under the one before it (and so, turned, just over it). */
const lift = (a: number) => `translateZ(${((16 - (a % 32)) * 0.12).toFixed(2)}px)`;

/** How a sheet lies when turned by t (0 to 1), hinged at the spine. */
export const leafPose = (a: number, t: number) => `rotateY(${(-180 * t).toFixed(3)}deg) ${lift(a)}`;

/** The more upright, the darker. */
const shadeAt = (t: number) => Math.max(0, SHADE * Math.sin(Math.PI * t));

const shadesOf = (leaf: HTMLElement) => leaf.querySelectorAll<HTMLElement>("[data-shade]");

/** Puts a sheet somewhere, still. */
export function poseTurn(leaf: HTMLElement, t: number) {
  const shades = shadesOf(leaf);
  leaf.style.transform = leafPose(Number(leaf.dataset.leaf), t);
  for (const shade of shades) shade.style.opacity = shadeAt(t).toFixed(4);
  for (const el of [leaf, ...shades]) for (const animation of el.getAnimations()) animation.cancel();
}

/** Turns a sheet the rest of the way. Runs off React, on the compositor. */
export async function animateTurn(leaf: HTMLElement, from: number, to: number, ms: number, easing: string) {
  const a = Number(leaf.dataset.leaf);
  const timing: KeyframeAnimationOptions = { duration: ms, easing, fill: "both" };
  const shade = Array.from({ length: 13 }, (_, i) => ({ opacity: shadeAt(from + ((to - from) * i) / 12) }));
  const animations = [
    leaf.animate([{ transform: leafPose(a, from) }, { transform: leafPose(a, to) }], timing),
    ...[...shadesOf(leaf)].map((el) => el.animate(shade, timing)),
  ];
  const finished = Promise.all(animations.map((animation) => animation.finished)).catch(() => {});
  // Browsers that are drawing few frames report the end late.
  await Promise.race([finished, pause(ms + 50)]);
}
