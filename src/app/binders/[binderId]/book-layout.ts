/**
 * The order of everything you can turn to in a binder, covers included.
 *
 * A position is where the reader is: -1 is the closed front cover, 0 to
 * pageCount - 1 are pages, pageCount is the closed back cover.
 *
 * Wide screens show spreads. Each side of a spread is a face, numbered in
 * reading order: face 0 is the front cover, face 1 its inside, faces 2 to
 * pageCount + 1 are the pages, then the inside of the back cover (when the last
 * page falls on the left) and the back cover. Spread s shows face 2s - 1 on the
 * left and face 2s on the right, so spread 0 is the closed binder (nothing on
 * the left, the front cover on the right) and the last spread is the binder
 * turned over (the back cover on the left, nothing on the right).
 *
 * Narrow screens show one face at a time: front cover, the pages, back cover.
 */

export type Face =
  | { kind: "none" }
  | { kind: "front" }
  | { kind: "back" }
  | { kind: "lining" }
  | { kind: "page"; index: number };

export const FRONT_COVER = -1;

const backCoverFace = (pageCount: number) => (pageCount % 2 === 0 ? pageCount + 3 : pageCount + 2);

export function spreadCount(pageCount: number): number {
  return (backCoverFace(pageCount) + 1) / 2 + 1;
}

export function spreadFace(face: number, pageCount: number): Face {
  if (face === 0) return { kind: "front" };
  if (face === 1) return { kind: "lining" };
  if (face >= 2 && face <= pageCount + 1) return { kind: "page", index: face - 2 };
  const back = backCoverFace(pageCount);
  if (face === back) return { kind: "back" };
  if (face === back - 1 && face === pageCount + 2) return { kind: "lining" };
  return { kind: "none" };
}

export function spreadOf(position: number, pageCount: number): number {
  if (position < 0) return 0;
  if (position >= pageCount) return spreadCount(pageCount) - 1;
  return Math.floor((position + 3) / 2);
}

export function positionOfSpread(spread: number, pageCount: number): number {
  if (spread <= 0) return FRONT_COVER;
  if (spread >= spreadCount(pageCount) - 1) return pageCount;
  return Math.min(pageCount - 1, Math.max(0, 2 * spread - 3));
}

/** Narrow screens: unit 0 is the front cover, then each page, then the back cover. */
export function singleFace(unit: number, pageCount: number): Face {
  if (unit <= 0) return { kind: "front" };
  if (unit > pageCount) return { kind: "back" };
  return { kind: "page", index: unit - 1 };
}

export function positionLabel(position: number, pageCount: number): string {
  if (position < 0) return "Front cover";
  if (position >= pageCount) return "Back cover";
  return `Page ${position + 1} of ${pageCount}`;
}
