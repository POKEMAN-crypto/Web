import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public-client";
import { PRICE_FIELDS, type CardPrice } from "./model";

export const PRICES_TAG = "prices";

/** Prices for Cardmarket products; ones without a price are left out. Cached for hours. */
export async function getPrices(cardmarketIds: number[]): Promise<CardPrice[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PRICES_TAG);

  const ids = [...new Set(cardmarketIds.filter((id) => Number.isInteger(id)))].sort((a, b) => a - b);
  const db = publicDb();
  const out: CardPrice[] = [];
  // Small batches keep each request URL short.
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("card_prices").select(PRICE_FIELDS).in("cardmarket_id", ids.slice(i, i + 200));
    if (error) throw new Error(`Loading prices failed: ${error.message}`);
    out.push(...data);
  }
  return out;
}
