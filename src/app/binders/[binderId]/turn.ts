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
  /** Done but for the swap to the still pages. */
  landed: boolean;
}

/** A sheet bends at the joints between this many strips. */
export const STRIPS = 5;
/** How far each joint bends at most, in degrees. Much more, and the free edge would swing back mid-turn. */
const BEND = 8;
const SHADE = 0.45;
const SAMPLES = 32;

/** The sheet between units a and a + 1 lies just under the one before it (and so, turned, just over it). */
const lift = (a: number) => `translateZ(${((16 - (a % 32)) * 0.12).toFixed(2)}px)`;

/** How a sheet as a whole lies when turned by t (0 to 1), hinged at the spine. */
export const leafPose = (a: number, t: number) => `rotateY(${(-180 * t).toFixed(3)}deg) ${lift(a)}`;

/** How a sheet bends and is lit: its free edge comes up first and settles last; the more upright, the darker. */
function turnPose(t: number) {
  const x = 2 * Math.PI * t;
  const bend = -BEND * (Math.sin(x) - Math.sin(3 * x) / 9);
  return {
    joint: `rotateY(${bend.toFixed(3)}deg)`,
    shade: (strip: number) => Math.max(0, SHADE * Math.sin(((180 * t - bend * strip) * Math.PI) / 180)),
  };
}

function parts(leaf: HTMLElement) {
  return {
    a: Number(leaf.dataset.leaf),
    joints: leaf.querySelectorAll<HTMLElement>("[data-joint]"),
    shades: leaf.querySelectorAll<HTMLElement>("[data-shade]"),
  };
}

const stripOf = (shade: HTMLElement) => Number(shade.dataset.shade);

/** Puts a sheet somewhere, still. */
export function poseTurn(leaf: HTMLElement, t: number) {
  const { a, joints, shades } = parts(leaf);
  const pose = turnPose(t);
  leaf.style.transform = leafPose(a, t);
  for (const joint of joints) joint.style.transform = pose.joint;
  for (const shade of shades) shade.style.opacity = pose.shade(stripOf(shade)).toFixed(4);
  for (const el of [leaf, ...joints, ...shades]) for (const animation of el.getAnimations()) animation.cancel();
}

/** Turns a sheet the rest of the way. Runs off React, on the compositor. */
export async function animateTurn(leaf: HTMLElement, from: number, to: number, ms: number, easing: string) {
  const { a, joints, shades } = parts(leaf);
  const steps = Array.from({ length: SAMPLES + 1 }, (_, i) => from + ((to - from) * i) / SAMPLES);
  const poses = steps.map(turnPose);
  const timing: KeyframeAnimationOptions = { duration: ms, easing, fill: "both" };
  const animations = [
    leaf.animate(steps.map((t) => ({ transform: leafPose(a, t) })), timing),
    ...[...joints].map((el) => el.animate(poses.map((p) => ({ transform: p.joint })), timing)),
    ...[...shades].map((el) => el.animate(poses.map((p) => ({ opacity: p.shade(stripOf(el)) })), timing)),
  ];
  const finished = Promise.all(animations.map((animation) => animation.finished)).catch(() => {});
  // Browsers that are drawing few frames report the end late.
  await Promise.race([finished, pause(ms + 50)]);
}
