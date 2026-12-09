export const CARD_LANGS = ["en", "ja"] as const;
export type CardLang = (typeof CARD_LANGS)[number];

export const LANG_LABELS: Record<CardLang, string> = { en: "English", ja: "Japanese" };

/**
 * Languages shown on the site. Japanese is supported by the schema and import
 * but switched off until there's a good image source for it; add "ja" here
 * (and import it with --lang=ja) to turn it back on.
 */
export const ENABLED_LANGS: readonly CardLang[] = ["en"];

/** Whether the UI needs language filters at all. */
export const HAS_LANG_CHOICE = ENABLED_LANGS.length > 1;

/** Label for the sets index link, e.g. "English sets", or "All sets" with one language. */
export function setsIndexLabel(lang: CardLang): string {
  return HAS_LANG_CHOICE ? `${LANG_LABELS[lang]} sets` : "All sets";
}

/** Cache tag for everything derived from the imported catalogue. */
export const CATALOGUE_TAG = "catalogue";

export const SEARCH_PAGE_SIZE = 40;

export function isCardLang(value: unknown): value is CardLang {
  return CARD_LANGS.some((lang) => lang === value);
}

/** A language from a URL, accepted only if it is enabled on the site. */
export function parseLang(value: unknown): CardLang | null {
  return isCardLang(value) && ENABLED_LANGS.includes(value) ? value : null;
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
/**
 * A card picture's URL. image_url is a base TCGdex or pokemontcg.io add a size
 * to, or (source "url") a complete small picture. "high" prefers the HD
 * picture (image_hd_url) when the card has one.
 */
export function cardImageUrl(base: string | null, source: string, quality: "low" | "high", hdUrl?: string | null): string | null {
  if (quality === "high" && hdUrl) return hdUrl;
  if (!base) return null;
  if (source === "url") return base;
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

/** Set logo or symbol: TCGdex's are stored without an extension, others (pokemontcg.io) as complete URLs. */
export function setAssetUrl(base: string | null): string | null {
  if (!base) return null;
  return base.startsWith("https://assets.tcgdex.net/") ? `${base}.webp` : base;
}

/** URL path segments for a card or set id like "en:ex1-12". */
export function splitId(id: string): { lang: string; tcgdexId: string } {
  const i = id.indexOf(":");
  return { lang: id.slice(0, i), tcgdexId: id.slice(i + 1) };
}
