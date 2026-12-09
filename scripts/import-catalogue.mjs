#!/usr/bin/env node
// Imports the card catalogue from TCGdex into Supabase.
//
//   node scripts/import-catalogue.mjs            fetch (cached) + build + report, no database writes
//   node scripts/import-catalogue.mjs --write    ...and upsert into Supabase
//   --refresh   re-download cards already in the cache
//   --lang=ja   import Japanese instead (default: English only; Japanese is
//               switched off on the site until it has a good image source)
//
// Card JSON is cached under .cache/tcgdex/ so re-runs only download new cards.

import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { buildDisplayName, normalizeNumber, normalizeText } from "../src/lib/catalogue/normalize.mjs";
import { printedVersions, reverseStats } from "./printed-versions.mjs";

const API = "https://api.tcgdex.net/v2";
const LANGS = ["en", "ja"];
const DEFAULT_LANGS = ["en"];
const EXCLUDED_SERIES = new Set(["tcgp"]); // Pokémon TCG Pocket: digital-only cards
const CONCURRENCY = 8;
const CACHE_DIR = path.resolve(".cache/tcgdex");
const PTCG_API = "https://api.pokemontcg.io/v2";
const PTCG_IMAGES = "https://images.pokemontcg.io";
const URL_CHECK_CACHE = path.resolve(".cache/url-checks.json");
const OVERRIDES_FILE = path.resolve("data/set-code-overrides.json");
const UPSERT_BATCH = 500;

const args = new Set(process.argv.slice(2));
const WRITE = args.has("--write");
const REFRESH = args.has("--refresh");
const langArg = [...args].find((a) => a.startsWith("--lang="))?.slice("--lang=".length);
const langs = langArg ? LANGS.filter((l) => l === langArg) : DEFAULT_LANGS;
if (langs.length === 0) throw new Error(`Unknown language: ${langArg}`);

// ---------------------------------------------------------------------------
// HTTP with timeout, retry and backoff
// ---------------------------------------------------------------------------

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {string} url
 * @returns {Promise<any>}
 */
async function getJson(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status} ${url}`);
      if (attempt >= 4) throw new Error(`HTTP ${res.status} after retries ${url}`);
    } catch (err) {
      if (attempt >= 4) throw err;
    }
    await sleep(500 * 2 ** attempt);
  }
}

/**
 * @template T, R
 * @param {T[]} items
 * @param {(item: T) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
async function mapLimit(items, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/**
 * @param {string} lang
 * @param {string} cardId
 */
async function getCardCached(lang, cardId) {
  const file = path.join(CACHE_DIR, lang, "cards", `${encodeURIComponent(cardId)}.json`);
  if (!REFRESH) {
    try {
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch {
      // not cached yet
    }
  }
  const card = await getJson(`${API}/${lang}/cards/${encodeURIComponent(cardId)}`);
  if (card) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(card));
  }
  return card;
}

// ---------------------------------------------------------------------------
// Row builders
// ---------------------------------------------------------------------------

/** @param {unknown} v */
const toInt = (v) => {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : null;
};

// TCGdex spells some rarities inconsistently ("Double rare" vs "Ultra Rare") and uses
// both "Rare Holo" and "Holo Rare" for the same thing. Map them to one spelling each.
/** @type {Record<string, string | null>} */
const RARITY_FIXES = {
  "None": null,
  "Rare Holo": "Holo Rare",
  "Double rare": "Double Rare",
  "Hyper rare": "Hyper Rare",
  "Illustration rare": "Illustration Rare",
  "Special illustration rare": "Special Illustration Rare",
  "Shiny rare": "Shiny Rare",
  "Shiny rare V": "Shiny Rare V",
  "Shiny rare VMAX": "Shiny Rare VMAX",
};

/** @param {unknown} rarity */
function normalizeRarity(rarity) {
  if (typeof rarity !== "string" || !rarity.trim()) return null;
  const r = rarity.trim();
  return r in RARITY_FIXES ? RARITY_FIXES[r] : r;
}

/** @param {string} localId */
const sortNumber = (localId) => toInt(localId.match(/\d+/)?.[0]);

/** @param {string | null | undefined} date */
const toDate = (date) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null);

/**
 * First third-party id found across the card's variants.
 * @param {any} card
 * @param {"cardmarket" | "tcgplayer"} key
 */
function thirdPartyId(card, key) {
  for (const v of card.variants_detailed ?? []) {
    const id = toInt(v?.thirdParty?.[key]);
    if (id) return id;
  }
  return null;
}

/**
 * @param {string} lang
 * @param {any} set
 * @param {Record<string, string>} overrides
 */
function buildSetRow(lang, set, overrides) {
  const code = overrides[`${lang}:${set.id}`] ?? set.abbreviation?.official ?? null;
  return {
    id: `${lang}:${set.id}`,
    lang,
    tcgdex_id: set.id,
    name: set.name,
    series_id: set.serie?.id ?? null,
    series_name: set.serie?.name ?? null,
    code,
    release_date: toDate(set.releaseDate),
    card_count_official: toInt(set.cardCount?.official),
    card_count_total: toInt(set.cardCount?.total),
    logo_url: set.logo ?? null,
    symbol_url: set.symbol ?? null,
    updated_at: new Date().toISOString(),
  };
}

/**
 * @param {string} lang
 * @param {ReturnType<typeof buildSetRow>} setRow
 * @param {any} card
 * @param {ReturnType<typeof import("./printed-versions.mjs").reverseStats>} stats the card's set (see printedVersions)
 */
function buildCardRow(lang, setRow, card, stats) {
  const localId = String(card.localId);
  return {
    id: `${lang}:${card.id}`,
    lang,
    set_id: setRow.id,
    tcgdex_id: card.id,
    local_id: localId,
    sort_number: sortNumber(localId),
    number_norm: normalizeNumber(localId),
    name: card.name,
    name_norm: normalizeText(card.name),
    display_name: buildDisplayName(card.name, setRow.code, localId),
    set_code: setRow.code,
    category: card.category ?? null,
    rarity: normalizeRarity(card.rarity),
    illustrator: card.illustrator ?? null,
    hp: toInt(card.hp),
    types: Array.isArray(card.types) ? card.types : null,
    dex_ids: Array.isArray(card.dexId) ? card.dexId.map(toInt).filter((n) => n !== null) : null,
    ...printedVersions(lang, card, { releaseDate: setRow.release_date, stats }),
    cardmarket_id: thirdPartyId(card, "cardmarket"),
    tcgplayer_id: thirdPartyId(card, "tcgplayer"),
    image_url: card.image ?? null,
    image_source: "tcgdex",
    search_text: normalizeText([card.name, setRow.code, localId, setRow.name].filter(Boolean).join(" ")),
    updated_at: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// URL existence checks (HEAD), cached between runs in .cache/url-checks.json
// ---------------------------------------------------------------------------

/** @type {Record<string, boolean> | null} */
let urlChecks = null;

/** @param {string} url */
async function urlExists(url) {
  if (!urlChecks) {
    try {
      urlChecks = JSON.parse(await fs.readFile(URL_CHECK_CACHE, "utf8"));
    } catch {
      urlChecks = {};
    }
  }
  const checks = /** @type {Record<string, boolean>} */ (urlChecks);
  if (url in checks) return checks[url];
  let ok = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(15_000) });
      if (res.status === 200 || res.status === 404 || res.status === 403) {
        ok = res.status === 200;
        break;
      }
    } catch {
      // retry
    }
    await sleep(500 * 2 ** attempt);
  }
  checks[url] = ok;
  return ok;
}

async function saveUrlChecks() {
  if (!urlChecks) return;
  await fs.mkdir(path.dirname(URL_CHECK_CACHE), { recursive: true });
  await fs.writeFile(URL_CHECK_CACHE, JSON.stringify(urlChecks));
}

/**
 * TCGdex lists logo/symbol URLs for some sets whose files don't exist.
 * Clear those so the app shows its fallback instead of a broken image.
 * @param {ReturnType<typeof buildSetRow>[]} setRows
 */
async function verifySetAssets(setRows) {
  let cleared = 0;
  await mapLimit(setRows, async (set) => {
    if (set.logo_url && !(await urlExists(`${set.logo_url}.webp`))) {
      set.logo_url = null;
      cleared++;
    }
    if (set.symbol_url && !(await urlExists(`${set.symbol_url}.webp`))) {
      set.symbol_url = null;
      cleared++;
    }
  });
  return cleared;
}

// ---------------------------------------------------------------------------
// English image fallback: pokemontcg.io, for cards TCGdex has no picture of
// ---------------------------------------------------------------------------

/** Maps TCGdex sets to pokemontcg.io set ids by name, then by id spelling. */
async function loadPtcgSetIndex() {
  const res = await getJson(`${PTCG_API}/sets?pageSize=250&select=id,name`);
  /** @type {{id: string, name: string}[]} */
  const sets = res?.data ?? [];
  return {
    byName: new Map(sets.map((s) => [normalizeText(s.name), s.id])),
    ids: new Set(sets.map((s) => s.id)),
  };
}

/**
 * @param {{ name: string, tcgdex_id: string }} setRow
 * @param {Awaited<ReturnType<typeof loadPtcgSetIndex>>} index
 */
function ptcgSetFor(setRow, index) {
  const byName = index.byName.get(normalizeText(setRow.name));
  if (byName) return byName;
  const candidates = [setRow.tcgdex_id.replace(/\./g, ""), setRow.tcgdex_id.replace(/\.5/g, "pt5")];
  return candidates.find((c) => index.ids.has(c)) ?? null;
}

/**
 * Fills image_url from pokemontcg.io for English cards without a TCGdex image,
 * only after confirming the image exists. Checks are cached between runs.
 * @param {ReturnType<typeof buildSetRow>[]} setRows
 * @param {ReturnType<typeof buildCardRow>[]} cardRows
 */
async function applyImageFallback(setRows, cardRows) {
  const missing = cardRows.filter((c) => c.lang === "en" && !c.image_url);
  if (missing.length === 0) return 0;

  const index = await loadPtcgSetIndex();
  const setsById = new Map(setRows.map((s) => [s.id, s]));

  let filled = 0;
  await mapLimit(missing, async (card) => {
    const setRow = setsById.get(card.set_id);
    const ptcgSet = setRow ? ptcgSetFor(setRow, index) : null;
    if (!ptcgSet) return;
    const numbers = [...new Set([card.local_id, card.number_norm.toUpperCase(), card.number_norm])];
    for (const num of numbers) {
      const base = `${PTCG_IMAGES}/${ptcgSet}/${encodeURIComponent(num)}`;
      if (await urlExists(`${base}.png`)) {
        card.image_url = base;
        card.image_source = "pokemontcg";
        filled++;
        return;
      }
    }
  });
  return filled;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function loadOverrides() {
  try {
    const raw = JSON.parse(await fs.readFile(OVERRIDES_FILE, "utf8"));
    return /** @type {Record<string, string>} */ (raw.codes ?? {});
  } catch (err) {
    if (/** @type {NodeJS.ErrnoException} */ (err).code === "ENOENT") return {};
    throw err;
  }
}

async function main() {
  const overrides = await loadOverrides();
  /** @type {ReturnType<typeof buildSetRow>[]} */
  const setRows = [];
  /** @type {ReturnType<typeof buildCardRow>[]} */
  const cardRows = [];
  /** @type {string[]} */
  const failures = [];

  for (const lang of langs) {
    const setList = await getJson(`${API}/${lang}/sets`);
    const sets = (await mapLimit(setList, (s) => getJson(`${API}/${lang}/sets/${encodeURIComponent(s.id)}`)))
      .filter((s) => s && !EXCLUDED_SERIES.has(s.serie?.id));

    let done = 0;
    for (const set of sets) {
      const setRow = buildSetRow(lang, set, overrides);
      setRows.push(setRow);
      const cards = await mapLimit(set.cards ?? [], async (brief) => {
        try {
          return await getCardCached(lang, brief.id);
        } catch (err) {
          failures.push(`${lang}:${brief.id} ${String(err)}`);
          return null;
        }
      });
      const stats = reverseStats(cards);
      for (const card of cards) if (card) cardRows.push(buildCardRow(lang, setRow, card, stats));
      done++;
      process.stdout.write(`\r[${lang}] sets ${done}/${sets.length}  cards ${cardRows.length}   `);
    }
    process.stdout.write("\n");
  }

  const clearedAssets = await verifySetAssets(setRows);
  console.log(`Missing set logos/symbols cleared: ${clearedAssets}`);
  if (langs.includes("en")) {
    const filled = await applyImageFallback(setRows, cardRows);
    console.log(`Images filled from pokemontcg.io: ${filled}`);
  }
  await saveUrlChecks();

  report(setRows, cardRows, failures);

  if (!WRITE) {
    console.log("\nDry run: nothing written. Re-run with --write to upsert into Supabase.");
    return;
  }
  await upsertAll(setRows, cardRows);
}

/**
 * @param {ReturnType<typeof buildSetRow>[]} setRows
 * @param {ReturnType<typeof buildCardRow>[]} cardRows
 * @param {string[]} failures
 */
function report(setRows, cardRows, failures) {
  const byLang = (/** @type {{lang: string}[]} */ rows, /** @type {string} */ l) => rows.filter((r) => r.lang === l).length;
  console.log("\n=== Import report ===");
  for (const l of langs) console.log(`${l}: ${byLang(setRows, l)} sets, ${byLang(cardRows, l)} cards`);

  const noCode = setRows.filter((s) => !s.code);
  console.log(`\nSets without a set code (${noCode.length}): names fall back to "Name (number)"`);
  for (const s of noCode.filter((s) => s.lang === "en")) console.log(`  ${s.id}  ${s.name}`);

  const rarities = new Map();
  for (const c of cardRows) {
    const key = `${c.lang} | ${c.rarity ?? "(none)"}`;
    rarities.set(key, (rarities.get(key) ?? 0) + 1);
  }
  console.log(`\nDistinct rarities (${rarities.size}):`);
  for (const [k, n] of [...rarities].sort()) console.log(`  ${k}  ×${n}`);

  const missing = (/** @type {keyof ReturnType<typeof buildCardRow>} */ f) => cardRows.filter((c) => !c[f]).length;
  console.log(`\nCards without image: ${missing("image_url")}`);
  const noImageBySet = new Map();
  for (const c of cardRows.filter((c) => !c.image_url)) noImageBySet.set(c.set_id, (noImageBySet.get(c.set_id) ?? 0) + 1);
  const setNames = new Map(setRows.map((s) => [s.id, s.name]));
  for (const [id, n] of [...noImageBySet].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
    console.log(`  ${id}  ${setNames.get(id)}: ${n}`);
  }
  console.log(`Cards without Cardmarket id: ${missing("cardmarket_id")}`);

  const dupes = cardRows.length - new Set(cardRows.map((c) => c.id)).size;
  console.log(`Duplicate card ids: ${dupes}`);
  console.log(`Fetch failures: ${failures.length}`);
  for (const f of failures.slice(0, 20)) console.log(`  ${f}`);
}

/**
 * @param {ReturnType<typeof buildSetRow>[]} setRows
 * @param {ReturnType<typeof buildCardRow>[]} cardRows
 */
async function upsertAll(setRows, cardRows) {
  process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local");

  const db = createClient(url, key, { auth: { persistSession: false } });

  /**
   * @param {"card_sets" | "cards"} table
   * @param {object[]} rows
   */
  async function upsert(table, rows) {
    for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
      const { error } = await db.from(table).upsert(rows.slice(i, i + UPSERT_BATCH), { onConflict: "id" });
      if (error) throw new Error(`${table} upsert failed at row ${i}: ${error.message}`);
      process.stdout.write(`\r${table}: ${Math.min(i + UPSERT_BATCH, rows.length)}/${rows.length}   `);
    }
    process.stdout.write("\n");
  }

  await upsert("card_sets", setRows);
  await upsert("cards", cardRows);
  console.log("Upsert complete.");
}

main().catch((err) => {
  console.error("\nImport failed:", err);
  process.exitCode = 1;
});
