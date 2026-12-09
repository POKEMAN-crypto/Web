// Binder vocabulary and input validation, shared by pages, client components
// and server actions. The database enforces the same rules (see the binders migration).

/** Cardmarket's condition scale, best to worst. */
export const CONDITIONS = [
  { code: "MT", label: "Mint" },
  { code: "NM", label: "Near Mint" },
  { code: "EX", label: "Excellent" },
  { code: "GD", label: "Good" },
  { code: "LP", label: "Light Played" },
  { code: "PL", label: "Played" },
  { code: "PO", label: "Poor" },
] as const;
export type Condition = (typeof CONDITIONS)[number]["code"];
export const DEFAULT_CONDITION: Condition = "NM";

export const VARIANTS = [
  { code: "normal", label: "Normal", flag: "has_normal" },
  { code: "holo", label: "Holo", flag: "has_holo" },
  { code: "reverse", label: "Reverse Holo", flag: "has_reverse" },
  { code: "first_edition", label: "1st Edition", flag: "has_first_edition" },
] as const;
export type Variant = (typeof VARIANTS)[number]["code"];

export const POCKET_LAYOUTS = [
  { pockets: 9, label: "9-pocket", description: "3 × 3, the standard size" },
  { pockets: 12, label: "12-pocket", description: "4 × 3, more cards per page" },
] as const;
export type Pockets = (typeof POCKET_LAYOUTS)[number]["pockets"];

/** Cover colours: swatch for the UI, matching the database's allowed values. */
export const COVER_COLORS = [
  { code: "black", label: "Black", swatch: "#1d1f24", etch: "#50545e" },
  { code: "red", label: "Red", swatch: "#b3261e", etch: "#6b140f" },
  { code: "blue", label: "Blue", swatch: "#1f4fb4", etch: "#112d68" },
  { code: "green", label: "Green", swatch: "#1e7a46", etch: "#0e4527" },
  { code: "purple", label: "Purple", swatch: "#6b3fb0", etch: "#3b2166" },
  { code: "yellow", label: "Yellow", swatch: "#d9a514", etch: "#87620a" },
  { code: "white", label: "White", swatch: "#e9e6df", etch: "#a39c8f" },
] as const;
export type CoverColor = (typeof COVER_COLORS)[number]["code"];

/**
 * Card sleeves. "clear" is the default and shows the card as it is; colours are
 * an extra chosen per card. Matches the database's allowed values.
 */
export const SLEEVES = [
  { code: "clear", label: "Clear", color: "transparent" },
  { code: "black", label: "Black", color: "#141519" },
  { code: "white", label: "White", color: "#ecebe6" },
  { code: "red", label: "Red", color: "#c0281f" },
  { code: "blue", label: "Blue", color: "#1f58c9" },
  { code: "green", label: "Green", color: "#1d8a4e" },
  { code: "yellow", label: "Yellow", color: "#e8b81c" },
  { code: "purple", label: "Purple", color: "#7b45c4" },
  { code: "pink", label: "Pink", color: "#e4609d" },
  { code: "gold", label: "Gold", color: "#c9a227" },
] as const;
export type Sleeve = (typeof SLEEVES)[number]["code"];
export const DEFAULT_SLEEVE: Sleeve = "clear";

export const BINDER_NAME_MAX = 60;
export const DEFAULT_PAGE_COUNT = 20;
export const MAX_PAGE_COUNT = 200;
export const PAGES_PER_ADD = 10;

export function conditionLabel(code: string): string {
  return CONDITIONS.find((c) => c.code === code)?.label ?? code;
}
export function variantLabel(code: string): string {
  return VARIANTS.find((v) => v.code === code)?.label ?? code;
}
export function sleeveColor(code: string): string {
  return SLEEVES.find((s) => s.code === code)?.color ?? "transparent";
}
export function sleeveLabel(code: string): string {
  return SLEEVES.find((s) => s.code === code)?.label ?? code;
}
/** Laser-etched cover designs (drawings: components/binders/cover-emblem.tsx). Matches the database. */
export const COVER_DESIGNS = [
  { code: "none", label: "Plain" },
  { code: "flame", label: "Flame" },
  { code: "water", label: "Water" },
  { code: "leaf", label: "Leaf" },
  { code: "bolt", label: "Lightning" },
  { code: "psychic", label: "Psychic" },
  { code: "moon", label: "Moon" },
  { code: "peaks", label: "Peaks" },
  { code: "star", label: "Star" },
] as const;
export type CoverDesign = (typeof COVER_DESIGNS)[number]["code"];
export const DEFAULT_COVER_DESIGN: CoverDesign = "none";

export function parseCoverDesign(value: unknown): CoverDesign | null {
  return COVER_DESIGNS.find((d) => d.code === value)?.code ?? null;
}

/** The colour a laser burns into this cover's leather. */
export function coverEtch(code: string): string {
  return COVER_COLORS.find((c) => c.code === code)?.etch ?? COVER_COLORS[0].etch;
}

/**
 * Where the open binder is: -1 is the closed front cover, 0 to pageCount - 1
 * are pages, pageCount is the closed back cover. From the `page` search param:
 * none means the front cover, "back" the back cover, a number that page.
 */
export function parseBookPosition(value: unknown, pageCount: number): number {
  if (value === undefined || value === null || value === "") return -1;
  if (value === "back") return pageCount;
  const n = Number.parseInt(String(value), 10);
  return Number.isInteger(n) ? Math.min(Math.max(n, 1), pageCount) - 1 : -1;
}

export function coverSwatch(code: string): string {
  return COVER_COLORS.find((c) => c.code === code)?.swatch ?? COVER_COLORS[0].swatch;
}

/** Variants that exist for a card; cards without variant data are "normal". */
export function availableVariants(card: Record<(typeof VARIANTS)[number]["flag"], boolean>): Variant[] {
  const list = VARIANTS.filter((v) => card[v.flag]).map((v) => v.code);
  return list.length ? list : ["normal"];
}

// ---------------------------------------------------------------------------
// Parsing untrusted input (form data, action arguments)
// ---------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CARD_ID = /^(en|ja):[A-Za-z0-9._\-]{1,60}$/;

export function parseBinderId(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
}
export function parseCardId(value: unknown): string | null {
  return typeof value === "string" && CARD_ID.test(value) ? value : null;
}
export function parseBinderName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= BINDER_NAME_MAX ? name : null;
}
export function parsePockets(value: unknown): Pockets | null {
  const n = Number(value);
  return POCKET_LAYOUTS.find((l) => l.pockets === n)?.pockets ?? null;
}
export function parseCoverColor(value: unknown): CoverColor | null {
  return COVER_COLORS.find((c) => c.code === value)?.code ?? null;
}
export function parseCondition(value: unknown): Condition | null {
  return CONDITIONS.find((c) => c.code === value)?.code ?? null;
}
export function parseVariant(value: unknown): Variant | null {
  return VARIANTS.find((v) => v.code === value)?.code ?? null;
}
export function parseSleeve(value: unknown): Sleeve | null {
  return SLEEVES.find((s) => s.code === value)?.code ?? null;
}
export function parseIndex(value: unknown, max: number): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isInteger(n) && n >= 0 && n < max ? n : null;
}

const SET_ID = /^(en|ja):[A-Za-z0-9._\-]{1,60}$/;
export function parseSetId(value: unknown): string | null {
  return typeof value === "string" && SET_ID.test(value) ? value : null;
}

/** A badge's position on a cover, as a fraction of its width or height (kept clear of the edges). */
export function parseBadgePosition(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? Math.min(0.94, Math.max(0.06, value)) : null;
}

/** Completion as a whole percentage; 100 only when every pocket is filled. */
export function goalPercent(have: number, need: number): number {
  if (need <= 0) return 0;
  return have >= need ? 100 : Math.min(99, Math.floor((have / need) * 100));
}

/** The most cards that can be added to a binder in one go. */
export const MAX_CARDS_PER_ADD = 60;

/**
 * Where `count` new cards go: the empty pockets from `start` onwards, then
 * empty pockets before it, then new pages (PAGES_PER_ADD at a time, up to
 * MAX_PAGE_COUNT). Returns null when even a full-size binder has no room.
 */
export function placeCards(
  filled: ReadonlySet<string>,
  layout: { pockets: number; pageCount: number },
  start: { page: number; slot: number },
  count: number,
): { pockets: { page: number; slot: number }[]; pageCount: number } | null {
  const { pockets } = layout;
  const at = (n: number) => ({ page: Math.floor(n / pockets), slot: n % pockets });
  const isFree = (n: number) => {
    const p = at(n);
    return !filled.has(`${p.page}:${p.slot}`);
  };
  const first = start.page * pockets + start.slot;
  const existing = layout.pageCount * pockets;
  const order = [
    ...Array.from({ length: Math.max(0, existing - first) }, (_, i) => first + i),
    ...Array.from({ length: Math.min(first, existing) }, (_, i) => i),
    ...Array.from({ length: MAX_PAGE_COUNT * pockets - existing }, (_, i) => existing + i),
  ];
  const chosen: number[] = [];
  for (const n of order) {
    if (chosen.length === count) break;
    if (isFree(n)) chosen.push(n);
  }
  if (chosen.length < count) return null;
  const lastPage = Math.max(...chosen.map((n) => at(n).page), 0);
  const pageCount =
    lastPage < layout.pageCount
      ? layout.pageCount
      : Math.min(MAX_PAGE_COUNT, layout.pageCount + Math.ceil((lastPage + 1 - layout.pageCount) / PAGES_PER_ADD) * PAGES_PER_ADD);
  return { pockets: chosen.map(at), pageCount };
}
