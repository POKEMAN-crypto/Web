// Card pictures and set logos beyond TCGdex, for scripts/import-catalogue.mjs.
//
// 1. pokemontcg.io (images served by Scrydex): for every English set it has,
//    each card gets image_hd_url (733×1024) for the big views; cards TCGdex has
//    no picture of get its small and large pictures; sets get its logo and
//    symbol when TCGdex has none. Card lists are cached in .cache/ptcg.
// 2. Limitless TCG: for cards still without a picture (recent promos, Energy
//    sets), the HD scan is converted to WebP and copied once into our own
//    storage bucket (card-images), so visitors never load it from Limitless.

import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { normalizeText } from "../src/lib/catalogue/normalize.mjs";

const PTCG_API = "https://api.pokemontcg.io/v2";
const PTCG_CACHE = path.resolve(".cache/ptcg");
const PTCG_SET_MAP_FILE = path.resolve("data/ptcg-set-map.json");
/** pokemontcg.io allows about 30 requests a minute without an API key. */
const PTCG_REQUEST_GAP_MS = 2100;
const DAY = 24 * 60 * 60 * 1000;
const LIMITLESS = "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci";
const BUCKET = "card-images";

const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/**
 * "001" → "1", "H01" → "h1", "TG01" → "tg1", "103a" → "103a": numbers as both sources can agree on.
 * @param {string} n
 */
export const numberKey = (n) => String(n).trim().toLowerCase().replace(/\d+/g, (d) => String(Number(d)));

let lastPtcgRequest = 0;
/**
 * A paced request; pokemontcg.io sometimes answers 500/502 for a while, so a
 * failed request is retried twice more after a pause.
 * @param {(url: string) => Promise<any>} getJson @param {string} url
 */
async function ptcgGet(getJson, url) {
  for (let round = 0; ; round++) {
    const wait = lastPtcgRequest + PTCG_REQUEST_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastPtcgRequest = Date.now();
    try {
      return await getJson(url);
    } catch (err) {
      if (round >= 2) throw err;
      await sleep(15_000);
    }
  }
}

/**
 * A cached JSON file, refreshed when older than maxAge.
 * @template T
 * @param {string} name @param {number} maxAge @param {() => Promise<T>} load
 * @returns {Promise<T>}
 */
async function cached(name, maxAge, load) {
  const file = path.join(PTCG_CACHE, name);
  try {
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs < maxAge) return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    // not cached yet
  }
  const data = await load();
  await fs.mkdir(PTCG_CACHE, { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
  return data;
}

/**
 * @typedef {{ id: string, name: string, ptcgoCode?: string, releaseDate: string, images?: { logo?: string, symbol?: string } }} PtcgSet
 * @typedef {{ id: string, name: string, number: string, images?: { small?: string, large?: string } }} PtcgCard
 */

/** @param {(url: string) => Promise<any>} getJson @returns {Promise<PtcgSet[]>} */
async function loadPtcgSets(getJson) {
  return cached("sets.json", DAY, async () => {
    const res = await ptcgGet(getJson, `${PTCG_API}/sets?pageSize=250&select=id,name,ptcgoCode,releaseDate,images`);
    if (!Array.isArray(res?.data)) throw new Error("pokemontcg.io set list has an unexpected format");
    return res.data;
  });
}

/**
 * @param {(url: string) => Promise<any>} getJson @param {PtcgSet} set
 * @returns {Promise<PtcgCard[]>}
 */
async function loadPtcgCards(getJson, set) {
  const recent = Date.now() - Date.parse(set.releaseDate.replace(/\//g, "-")) < 120 * DAY;
  return cached(`cards-${set.id}.json`, recent ? DAY : 7 * DAY, async () => {
    /** @type {PtcgCard[]} */
    const cards = [];
    for (let page = 1; page <= 20; page++) {
      const q = encodeURIComponent(`set.id:${set.id}`);
      const res = await ptcgGet(getJson, `${PTCG_API}/cards?q=${q}&page=${page}&pageSize=250&select=id,name,number,images`);
      if (!Array.isArray(res?.data)) throw new Error(`pokemontcg.io cards of ${set.id} have an unexpected format`);
      cards.push(...res.data);
      if (cards.length >= (res.totalCount ?? 0) || res.data.length === 0) break;
    }
    return cards;
  });
}

/** Sets whose names differ and whose code is shared, checked by hand: '<lang>:<tcgdex id>' → pokemontcg.io id. */
async function loadSetMap() {
  try {
    const raw = JSON.parse(await fs.readFile(PTCG_SET_MAP_FILE, "utf8"));
    return /** @type {Record<string, string>} */ (raw.sets ?? {});
  } catch {
    return {};
  }
}

/**
 * @param {{ id: string, tcgdex_id: string, name: string, code: string | null, release_date: string | null }} setRow
 * @param {PtcgSet[]} sets @param {Record<string, string>} map
 */
function ptcgSetFor(setRow, sets, map) {
  if (map[setRow.id]) return sets.find((s) => s.id === map[setRow.id]) ?? null;
  const name = normalizeText(setRow.name);
  const byName = sets.find((s) => normalizeText(s.name) === name);
  if (byName) return byName;
  const spellings = [setRow.tcgdex_id.replace(/\./g, ""), setRow.tcgdex_id.replace(/\.5/g, "pt5")];
  const byId = sets.find((s) => spellings.includes(s.id));
  if (byId) return byId;
  // Same code and release day, only when exactly one set fits.
  const byCode = sets.filter((s) => setRow.code && s.ptcgoCode === setRow.code && s.releaseDate.replace(/\//g, "-") === setRow.release_date);
  return byCode.length === 1 ? byCode[0] : null;
}

/** Whether two card names are the same card ("Mew ex" / "Mew ex", "Pikachu" / "Pikachu (Classic)"). */
function sameName(/** @type {string} */ a, /** @type {string} */ b) {
  const x = normalizeText(a);
  const y = normalizeText(b);
  return x === y || x.includes(y) || y.includes(x);
}

/**
 * Fills pictures, HD pictures and set logos from pokemontcg.io. Mutates the rows.
 * @param {any[]} setRows @param {any[]} cardRows
 * @param {{ getJson: (url: string) => Promise<any>, urlExists: (url: string) => Promise<boolean> }} helpers
 */
export async function applyPtcgImages(setRows, cardRows, { getJson, urlExists }) {
  const [sets, map] = await Promise.all([loadPtcgSets(getJson), loadSetMap()]);
  const cardsBySet = new Map();
  for (const c of cardRows) if (c.lang === "en") (cardsBySet.get(c.set_id) ?? cardsBySet.set(c.set_id, []).get(c.set_id)).push(c);

  const stats = { sets: 0, hd: 0, filled: 0, logos: 0, symbols: 0, /** @type {string[]} */ failed: [] };
  let done = 0;
  const english = setRows.filter((s) => s.lang === "en");
  for (const setRow of english) {
    done++;
    const ptcg = ptcgSetFor(setRow, sets, map);
    if (!ptcg) continue;
    stats.sets++;
    process.stdout.write(`\rpokemontcg.io: set ${done}/${english.length}   `);

    if (!setRow.logo_url && ptcg.images?.logo && (await urlExists(ptcg.images.logo))) {
      setRow.logo_url = ptcg.images.logo;
      stats.logos++;
    }
    if (!setRow.symbol_url && ptcg.images?.symbol && (await urlExists(ptcg.images.symbol))) {
      setRow.symbol_url = ptcg.images.symbol;
      stats.symbols++;
    }

    const ours = cardsBySet.get(setRow.id) ?? [];
    if (ours.length === 0) continue;
    /** @type {PtcgCard[]} */
    let theirs;
    try {
      theirs = await loadPtcgCards(getJson, ptcg);
    } catch (err) {
      // Keep going: this set keeps its TCGdex pictures until the next run.
      stats.failed.push(`${setRow.id} (${err instanceof Error ? err.message : err})`);
      continue;
    }
    const byNumber = new Map(theirs.map((c) => [numberKey(c.number), c]));
    for (const card of ours) {
      let match = byNumber.get(numberKey(card.local_id));
      if (match && !sameName(match.name, card.name)) match = undefined;
      if (!match) {
        // Sets numbered differently (Classic Collections): the only card with that name.
        const named = theirs.filter((c) => sameName(c.name, card.name));
        if (named.length === 1) match = named[0];
      }
      const large = match?.images?.large;
      const small = match?.images?.small;
      if (!large || !small) continue;
      card.image_hd_url = large;
      stats.hd++;
      if (!card.image_url) {
        stats.filled++;
        card.image_url = small;
        card.image_source = "url";
      }
    }
  }
  process.stdout.write("\n");
  return stats;
}

/**
 * Copies pictures from Limitless TCG for English cards still without one, into our storage.
 * Without a database client (dry run), only counts what it would copy.
 * @param {any[]} cardRows
 * @param {{ db: import("@supabase/supabase-js").SupabaseClient | null, supabaseUrl: string | null, urlExists: (url: string) => Promise<boolean> }} options
 */
export async function copyFromLimitless(cardRows, { db, supabaseUrl, urlExists }) {
  // Limitless files pictures by set code and number only, so a code two sets
  // share (30th Celebration and its Classic Collection are both "30C") could
  // give a card another card's picture: those sets are skipped.
  const setsPerCode = new Map();
  for (const c of cardRows) if (c.lang === "en" && c.set_code) (setsPerCode.get(c.set_code) ?? setsPerCode.set(c.set_code, new Set()).get(c.set_code)).add(c.set_id);
  const missing = cardRows.filter((c) => c.lang === "en" && !c.image_url && c.set_code && setsPerCode.get(c.set_code).size === 1);
  const stats = { copied: 0, alreadyCopied: 0, wouldCopy: 0, notFound: 0 };
  /** @type {Map<string, boolean>} */
  const setAvailable = new Map();

  for (const card of missing) {
    const code = String(card.set_code);
    const number = /^\d+$/.test(card.local_id) ? card.local_id.padStart(3, "0") : card.local_id;
    const source = `${LIMITLESS}/${encodeURIComponent(code)}/${encodeURIComponent(`${code}_${number}_R_EN`)}`;
    // One probe per set first: most sets aren't there at all.
    if (!setAvailable.has(code)) setAvailable.set(code, await urlExists(`${source}_LG.png`));
    if (!setAvailable.get(code)) {
      stats.notFound++;
      continue;
    }

    const objectPath = `en/${card.tcgdex_id}`;
    const publicBase = supabaseUrl ? `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${objectPath}` : null;
    if (publicBase && (await headOk(`${publicBase}/hd.webp`))) {
      setCopied(card, publicBase);
      stats.alreadyCopied++;
      continue;
    }
    if (!db || !publicBase) {
      if (await urlExists(`${source}.png`)) stats.wouldCopy++;
      else stats.notFound++;
      continue;
    }

    const res = await fetch(`${source}.png`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) {
      stats.notFound++;
      continue;
    }
    const png = Buffer.from(await res.arrayBuffer());
    const [hd, low] = await Promise.all([
      sharp(png).resize({ width: 734, withoutEnlargement: true }).webp({ quality: 86 }).toBuffer(),
      sharp(png).resize({ width: 245 }).webp({ quality: 80 }).toBuffer(),
    ]);
    for (const [name, body] of /** @type {const} */ ([["hd.webp", hd], ["low.webp", low]])) {
      const { error } = await db.storage.from(BUCKET).upload(`${objectPath}/${name}`, body, { contentType: "image/webp", upsert: true });
      if (error) throw new Error(`Uploading ${objectPath}/${name} failed: ${error.message}`);
    }
    setCopied(card, publicBase);
    stats.copied++;
    process.stdout.write(`\rLimitless: copied ${stats.copied}   `);
  }
  if (stats.copied) process.stdout.write("\n");
  return stats;
}

/** @param {any} card @param {string} publicBase */
function setCopied(card, publicBase) {
  card.image_url = `${publicBase}/low.webp`;
  card.image_hd_url = `${publicBase}/hd.webp`;
  card.image_source = "url";
}

/** Uncached existence check, for our own uploads. @param {string} url */
async function headOk(url) {
  try {
    return (await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(15_000) })).ok;
  } catch {
    return false;
  }
}
