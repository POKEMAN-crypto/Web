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
  { code: "black", label: "Black", swatch: "#1d1f24" },
  { code: "red", label: "Red", swatch: "#b3261e" },
  { code: "blue", label: "Blue", swatch: "#1f4fb4" },
  { code: "green", label: "Green", swatch: "#1e7a46" },
  { code: "purple", label: "Purple", swatch: "#6b3fb0" },
  { code: "yellow", label: "Yellow", swatch: "#d9a514" },
  { code: "white", label: "White", swatch: "#e9e6df" },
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
