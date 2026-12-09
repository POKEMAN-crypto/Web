export const CARD_LANGS = ["en", "ja"] as const;
export type CardLang = (typeof CARD_LANGS)[number];

export const LANG_LABELS: Record<CardLang, string> = { en: "English", ja: "Japanese" };

/** Cache tag for everything derived from the imported catalogue. */
export const CATALOGUE_TAG = "catalogue";

export const SEARCH_PAGE_SIZE = 40;

export function isCardLang(value: unknown): value is CardLang {
  return CARD_LANGS.some((lang) => lang === value);
}

export function parseLang(value: unknown): CardLang | null {
  return isCardLang(value) ? value : null;
}

/** Positive integer page number from a search param, defaulting to 1. */
export function parsePage(value: unknown): number {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 500 ? n : 1;
}

export type ImageSource = "tcgdex" | "pokemontcg";

/**
 * Card image URL for a stored base URL. "low" (~245px wide) is for grids,
 * "high" (~600–730px) for detail views. Each source has its own file naming.
 */
export function cardImageUrl(base: string | null, source: string, quality: "low" | "high"): string | null {
  if (!base) return null;
  if (source === "pokemontcg") return quality === "high" ? `${base}_hires.png` : `${base}.png`;
  return `${base}/${quality}.webp`;
}

/**
 * How an image loads: "lazy" when scrolled near, "eager" immediately (visible
 * without scrolling), "lcp" immediately at high priority (the page's main image).
 */
export type ImageLoading = "lazy" | "eager" | "lcp";

export function imageLoadingProps(loading: ImageLoading): { loading: "lazy" | "eager"; fetchPriority?: "high" } {
  return loading === "lcp" ? { loading: "eager", fetchPriority: "high" } : { loading };
}

/** Set logo or symbol from TCGdex (the stored URL has no extension). */
export function setAssetUrl(base: string | null): string | null {
  return base ? `${base}.webp` : null;
}

/** URL path segments for a card or set id like "en:ex1-12". */
export function splitId(id: string): { lang: string; tcgdexId: string } {
  const i = id.indexOf(":");
  return { lang: id.slice(0, i), tcgdexId: id.slice(i + 1) };
}
