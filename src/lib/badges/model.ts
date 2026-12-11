/** The set a badge was earned with, as far as its badge shows it. */
export interface BadgeSet {
  id: string;
  name: string;
  /** Its icon's picture. */
  symbolUrl: string | null;
  /** A few letters, for sets without an icon. */
  label: string;
}

export interface EarnedBadge {
  id: string;
  code: string;
  name: string;
  /** For Master Set Stars. */
  set: BadgeSet | null;
  earnedAt: string;
}

const ENAMELS = ["#1d3f9e", "#0d6e4a", "#8a1026", "#4f1f91", "#0c6a7d", "#a1480c", "#1c2533", "#8f1a66"];

/** The enamel of a set's badge, unless its icon has a colour of its own. */
export function enamelFor(setId: string): string {
  let hash = 7;
  for (const c of setId) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return ENAMELS[hash % ENAMELS.length];
}
