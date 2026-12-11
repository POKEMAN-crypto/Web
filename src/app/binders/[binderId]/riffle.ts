/** A run of page turns on the way to a card: several sheets in the air at once. */
export interface Riffle {
  /** The unit it starts at, once a closed cover has been opened. */
  from: number;
  to: number;
  forward: boolean;
  /** The turns, in order: n is the one between units n and n + 1. */
  turns: number[];
  /** Waiting (and opening the cover), turning, or done but for the swap to the still pages. */
  phase: "ready" | "turning" | "landed";
}

/** Past this many turns, only the first and last few are shown. */
const MOST = 9;

export function riffleTurns(from: number, to: number): number[] {
  const far = Math.abs(to - from);
  const steps = Array.from({ length: far }, (_, i) => i).filter((i) => far <= MOST || i < 5 || i >= far - 4);
  return steps.map((i) => (to > from ? from + i : from - 1 - i));
}

/** How a sheet lies: they're stacked a hair apart, so they never cut through each other. */
export function leafTransform(i: number, riffle: Riffle, turned: boolean): string {
  const middle = (riffle.turns.length - 1) / 2;
  const lift = (riffle.forward ? middle - i : i - middle) * 1.2;
  return `rotateY(${turned === riffle.forward ? -180 : 0}deg) translateZ(${lift}px)`;
}

const TURN_MS = 950;
const LAST_TURN_MS = 1200;
const BETWEEN_MS = 150;
const EASING = "cubic-bezier(0.42, 0.02, 0.26, 1)";

/** Turns a layer's sheets one after another, overlapping, slowing toward the end. Runs off React, on the compositor. */
export function animateRiffle(layer: HTMLElement, riffle: Riffle): Animation[] {
  const leaves = [...layer.querySelectorAll<HTMLElement>("[data-leaf]")];
  const last = leaves.length - 1;
  return leaves.flatMap((leaf, i) => {
    const timing: KeyframeAnimationOptions = {
      duration: i === last ? LAST_TURN_MS : TURN_MS,
      delay: last > 0 ? BETWEEN_MS * last * (i / last) ** 1.25 : 0,
      easing: EASING,
      fill: "both",
    };
    const turn = leaf.animate([{ transform: leafTransform(i, riffle, false) }, { transform: leafTransform(i, riffle, true) }], timing);
    // Darker as it stands up.
    const shades = [...leaf.querySelectorAll<HTMLElement>("[data-shade]")].map((el) => el.animate([{ opacity: 0 }, { opacity: 0.45 }, { opacity: 0 }], timing));
    return [turn, ...shades];
  });
}

/** Waits for a layer's pictures, but not for long. */
export function picturesReady(layer: HTMLElement | null, most: number): Promise<unknown> {
  const pictures = [...(layer?.querySelectorAll("img") ?? [])].map((img) => {
    img.loading = "eager";
    return img.decode().catch(() => {});
  });
  return Promise.race([Promise.all(pictures), pause(most)]);
}

export const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
