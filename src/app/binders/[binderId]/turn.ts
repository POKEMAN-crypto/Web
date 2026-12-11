import { pause } from "./riffle";

/** One page being turned by hand (a button, an arrow key, a drag or a swipe). */
export interface Turn {
  /** The page between units a and a + 1. */
  a: number;
  /** Where it starts: 0 shows unit a, 1 shows unit a + 1. */
  from: 0 | 1;
  /** Waiting for its pictures, turning, or done but for the swap to the still pages. */
  phase: "ready" | "turning" | "landed";
}

/** A sheet bends at the joints between this many strips. */
export const STRIPS = 6;
/** How far each joint bends at most, in degrees. */
const BEND = 8;
const SHADE = 0.45;
const SAMPLES = 32;

/**
 * How a sheet lies when turned by t (0 to 1): hinged at the spine, its free
 * edge coming up first and settling last, darker the more upright it is.
 */
export function turnPose(t: number) {
  const bend = -BEND * Math.sin(2 * Math.PI * t);
  return {
    leaf: `rotateY(${-180 * t}deg)`,
    joint: `rotateY(${bend}deg)`,
    shade: (strip: number) => Math.max(0, SHADE * Math.sin(((180 * t - bend * strip) * Math.PI) / 180)),
  };
}

function parts(layer: HTMLElement) {
  return {
    leaf: layer.querySelector<HTMLElement>("[data-leaf]"),
    joints: layer.querySelectorAll<HTMLElement>("[data-joint]"),
    shades: layer.querySelectorAll<HTMLElement>("[data-shade]"),
  };
}

const stripOf = (shade: HTMLElement) => Number(shade.dataset.shade);

/** Puts a sheet where the pointer is holding it. */
export function poseTurn(layer: HTMLElement, t: number) {
  const { leaf, joints, shades } = parts(layer);
  const pose = turnPose(t);
  if (leaf) leaf.style.transform = pose.leaf;
  for (const joint of joints) joint.style.transform = pose.joint;
  for (const shade of shades) shade.style.opacity = String(pose.shade(stripOf(shade)));
}

/** Turns a sheet the rest of the way. Runs off React, on the compositor. */
export async function animateTurn(layer: HTMLElement, from: number, to: number, ms: number, easing: string) {
  const { leaf, joints, shades } = parts(layer);
  const poses = Array.from({ length: SAMPLES + 1 }, (_, i) => turnPose(from + ((to - from) * i) / SAMPLES));
  const timing: KeyframeAnimationOptions = { duration: ms, easing, fill: "both" };
  const animations = [
    ...(leaf ? [leaf.animate(poses.map((p) => ({ transform: p.leaf })), timing)] : []),
    ...[...joints].map((el) => el.animate(poses.map((p) => ({ transform: p.joint })), timing)),
    ...[...shades].map((el) => el.animate(poses.map((p) => ({ opacity: p.shade(stripOf(el)) })), timing)),
  ];
  const finished = Promise.all(animations.map((a) => a.finished)).catch(() => {});
  // Browsers that are drawing few frames report the end late.
  await Promise.race([finished, pause(ms + 100)]);
}
