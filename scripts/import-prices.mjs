#!/usr/bin/env node
// Loads Cardmarket's public daily price guide into public.card_prices.
//
//   node scripts/import-prices.mjs           download + match + report, no database writes
//   node scripts/import-prices.mjs --write   ...and upsert into Supabase, if the guide is newer
//                                             than the saved prices (--force: write anyway)
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in the environment
// (e.g. `node --env-file=.env.local scripts/import-prices.mjs --write`).
// Cardmarket makes the file once a day, at no fixed time; the nightly GitHub
// Actions job (.github/workflows/prices.yml) runs this several times so the
// new file is picked up soon after it appears.

import { createClient } from "@supabase/supabase-js";

const GUIDE_URL = "https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json"; // 6 = Pokémon
const MAX_BYTES = 100 * 1024 * 1024;
const BATCH = 1000;
const WRITE = process.argv.includes("--write");
/** Write even when the saved prices are already from this guide. */
const FORCE = process.argv.includes("--force");

/** A price in euros, or null for a missing or nonsensical value. */
function price(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 1e9 ? Math.round(value * 100) / 100 : null;
}

async function downloadGuide() {
  const res = await fetch(GUIDE_URL, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Price guide download failed: HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("Price guide is unexpectedly large");
  const data = JSON.parse(text);
  const createdAt = new Date(data?.createdAt);
  if (!Array.isArray(data?.priceGuides) || Number.isNaN(createdAt.getTime())) throw new Error("Price guide has an unexpected format");
  return { createdAt: createdAt.toISOString(), entries: data.priceGuides };
}

/** @param {import("@supabase/supabase-js").SupabaseClient} db */
async function ourCardmarketIds(db) {
  const ids = new Set();
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await db
      .from("cards")
      .select("cardmarket_id")
      .not("cardmarket_id", "is", null)
      .order("id")
      .range(from, from + BATCH - 1);
    if (error) throw new Error(`Reading cards failed: ${error.message}`);
    for (const row of data) ids.add(row.cardmarket_id);
    if (data.length < BATCH) return ids;
  }
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const [guide, wanted] = await Promise.all([downloadGuide(), ourCardmarketIds(db)]);
  const rows = [];
  for (const e of guide.entries) {
    if (!Number.isInteger(e?.idProduct) || !wanted.has(e.idProduct)) continue;
    rows.push({
      cardmarket_id: e.idProduct,
      avg: price(e.avg),
      low: price(e.low),
      trend: price(e.trend),
      avg1: price(e.avg1),
      avg7: price(e.avg7),
      avg30: price(e.avg30),
      avg_foil: price(e["avg-holo"]),
      low_foil: price(e["low-holo"]),
      trend_foil: price(e["trend-holo"]),
      avg1_foil: price(e["avg1-holo"]),
      avg7_foil: price(e["avg7-holo"]),
      avg30_foil: price(e["avg30-holo"]),
      guide_date: guide.createdAt,
    });
  }

  console.log(`Price guide from ${guide.createdAt}: ${guide.entries.length} products`);
  console.log(`Our cards point to ${wanted.size} Cardmarket products; ${rows.length} have prices`);
  if (!WRITE) {
    console.log("Dry run: nothing written. Re-run with --write to upsert into Supabase.");
    return;
  }
  // Scheduled runs come several times a night; only a newer guide is written.
  const latest = await db.from("card_prices").select("guide_date").order("guide_date", { ascending: false }).limit(1).maybeSingle();
  if (latest.error) throw new Error(`Reading saved prices failed: ${latest.error.message}`);
  if (!FORCE && latest.data && new Date(latest.data.guide_date) >= new Date(guide.createdAt)) {
    console.log(`Already up to date (saved prices are from ${new Date(latest.data.guide_date).toISOString()}). Nothing written.`);
    return;
  }
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await db.from("card_prices").upsert(rows.slice(i, i + BATCH), { onConflict: "cardmarket_id" });
    if (error) throw new Error(`Saving prices failed: ${error.message}`);
  }
  console.log(`Saved ${rows.length} prices.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
