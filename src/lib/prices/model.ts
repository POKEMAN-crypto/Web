// Cardmarket prices: which figures apply to a card version, and links to offers.
// Shared by server pages and client components.

import type { Condition, Variant } from "@/lib/binders/model";

/** A row of public.card_prices (euros). */
export interface CardPrice {
  cardmarket_id: number;
  low: number | null;
  trend: number | null;
  avg30: number | null;
  low_foil: number | null;
  trend_foil: number | null;
  avg30_foil: number | null;
  guide_date: string;
}

export const PRICE_FIELDS = "cardmarket_id, low, trend, avg30, low_foil, trend_foil, avg30_foil, guide_date";

/** The figures for one version of a card. */
export interface VersionPrice {
  /** Lowest current offer, any condition ("From" on Cardmarket). */
  from: number | null;
  trend: number | null;
  avg30: number | null;
}

/**
 * Cardmarket keeps one product per card: its foil figures are the reverse holo,
 * the rest are the card as printed (normal or holo). It has no separate
 * 1st Edition prices, so those get none rather than the far lower unlimited one.
 */
export function versionPrice(price: CardPrice | null | undefined, variant: Variant | string): VersionPrice | null {
  if (!price || variant === "first_edition") return null;
  const p =
    variant === "reverse"
      ? { from: price.low_foil, trend: price.trend_foil, avg30: price.avg30_foil }
      : { from: price.low, trend: price.trend, avg30: price.avg30 };
  return p.from === null && p.trend === null && p.avg30 === null ? null : p;
}

/** The figure used for collection values: the trend, else the 30-day average. */
export function valueOf(price: VersionPrice | null): number | null {
  return price?.trend ?? price?.avg30 ?? null;
}

const euros = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
export const formatEuro = (n: number) => euros.format(n);

/** "9 December 2026": the day Cardmarket made the price guide. */
export function guideDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });
}

// Cardmarket's own filter codes for its offers list.
const CONDITION_CODES: Record<Condition, number> = { MT: 1, NM: 2, EX: 3, GD: 4, LP: 5, PL: 6, PO: 7 };

/**
 * The card's offers on Cardmarket: English copies, at least `condition` if
 * given, and only reverse holos / 1st Editions for those versions.
 */
/** Cardmarket's search for a card name, for the few cards with no Cardmarket product of their own. */
export function cardmarketSearchUrl(name: string): string {
  return `https://www.cardmarket.com/en/Pokemon/Products/Search?${new URLSearchParams({ searchString: name })}`;
}

export function cardmarketUrl(cardmarketId: number, options: { condition?: Condition; variant?: Variant } = {}): string {
  const params = new URLSearchParams({ idProduct: String(cardmarketId), language: "1" });
  if (options.condition) params.set("minCondition", String(CONDITION_CODES[options.condition]));
  if (options.variant === "reverse") params.set("isReverseHolo", "Y");
  if (options.variant === "first_edition") params.set("isFirstEd", "Y");
  return `https://www.cardmarket.com/en/Pokemon/Products?${params}`;
}
