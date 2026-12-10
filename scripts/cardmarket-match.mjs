// Fills cardmarket_id for cards TCGdex has no Cardmarket product for, from Cardmarket's public product list.
//
// Cardmarket names Pokémon singles "Name [Ability | Attack | ...]", without card numbers, so a card is matched
// by its name plus its ability and attack names, within the Cardmarket expansion that best fits its set. Sets
// where some cards already have ids are looked up only in those cards' expansions. When an expansion has
// several products with the same name and attacks (regular, full art, stamped...), they are paired in order:
// our cards by number, Cardmarket's by product id. A group with fewer products than cards is left alone.

import fs from "node:fs/promises";
import path from "node:path";

const LIST_URL = "https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json"; // 6 = Pokémon
const CACHE_FILE = path.resolve(".cache/cardmarket/products_singles_6.json");
const DAY = 24 * 60 * 60 * 1000;
const MAX_BYTES = 100 * 1024 * 1024;

/**
 * Cardmarket expansions of Japanese cards, which share the list with English ones. TCGdex points some English
 * cards at them; those ids are dropped and the cards matched again among English products.
 */
const JAPANESE_EXPANSIONS = new Map([[4159, "Japanese XY promos (Suzukisan, Mario Pikachu...)"]]);

/** @typedef {{ idProduct: number, idExpansion: number, name: string, base: string, tokens: string[] }} Product */

/**
 * Lowercase, no diacritics, hyphens and odd apostrophes unified, single spaces. Spells the symbols the way
 * Cardmarket does ("☆" Gold Star, "δ" Delta Species, ♀/♂ F/M) and drops level tags ("Lv.10", "LV.X"), which
 * Cardmarket adds and TCGdex mostly leaves out.
 * @param {string} s
 */
export function normName(s) {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/δ\s*delta species/g, "δ")
    .replace(/δ/g, " delta ")
    .replace(/☆|★/g, " gold star ")
    .replace(/♀/g, " f ")
    .replace(/♂/g, " m ")
    .replace(/\blv\.?\s*(x|\d+)\b/g, " ")
    .replace(/[-–—_:]/g, " ")
    .replace(/[^a-z0-9'.& ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Snorlax GX [Collapse | Pulverizing Pancake GX]" -> base and bracket tokens. @param {string} name */
export function splitProductName(name) {
  // Short brackets before the attack list are part of the name: "Toxicroak [G] Lv.45 [...]", "Nidoran [F] [...]".
  name = name.replace(/\[([A-Za-z0-9]{1,3})\](?=.*\[)/g, " $1 ");
  // Mega Evolutions are written "MVenusaur EX".
  name = name.replace(/^M(?=[A-Z][a-z])/, "M ");
  const m = /^(.*?)\s*\[(.*)\]\s*$/.exec(name);
  if (!m) return { base: normName(name), tokens: [] };
  return { base: normName(m[1]), tokens: m[2].split("|").map(normName).filter(Boolean) };
}

/** Ability and attack names of a TCGdex card. @param {any} card */
export function cardTokens(card) {
  // Cardmarket leaves Ancient Traits ("Ω Barrier", "Δ Plus") out of its names.
  // Some TCGdex cards carry a placeholder ability named "{title}".
  const abilities = (card.abilities ?? []).filter(
    (/** @type {any} */ a) => a?.type !== "Ancient Trait" && typeof a?.name === "string" && !a.name.includes("{"),
  );
  const names = [...abilities, ...(card.attacks ?? [])].map((x) => (typeof x?.name === "string" ? normName(x.name) : ""));
  return names.filter(Boolean);
}

const KINDS = ["ex", "gx", "v", "vmax", "vstar", "gold star", "legend", "break", "prime", "lv.x"];
/** Words many unrelated cards share, so they don't count as a name in common. */
const FILLER_WORDS = new Set(["gold", "star", "delta", "species", "energy", "team", "the", "and", "basic", "mega"]);

/**
 * Loose test for a TCGdex id whose product name is spelled differently ("Imposter"/"Impostor", "alpha"/"α"):
 * the names share a word and are the same kind of card (both ex, both GX, both Gold Star... or neither).
 * @param {string} cardName @param {Product} p
 */
function couldBeSameCard(cardName, p) {
  const greek = (/** @type {string} */ n) => n.replace(/α/g, " alpha ").replace(/β/g, " beta ").replace(/γ/g, " gamma ");
  const ours = normName(greek(cardName)).replace(/(?<!gold )\bstar\b/g, "gold star");
  // Only the name: drop the attack list, keep short markers like "[Ice]" or "[G]".
  const theirs = normName(greek(p.name.replace(/\[[^\]]*\|[^\]]*\]/g, "").replace(/[[\]]/g, " ")));
  const words = (/** @type {string} */ n) =>
    new Set(n.split(" ").filter((w) => w.length > 2 && !KINDS.includes(w) && !FILLER_WORDS.has(w)));
  const a = words(ours);
  if (![...words(theirs)].some((w) => a.has(w))) return false;
  const kind = (/** @type {string} */ n) => KINDS.filter((k) => ` ${n} `.includes(` ${k} `)).join();
  return kind(ours) === kind(theirs);
}

/** Name without a leading "basic" ("Basic Grass Energy"). @param {string} n */
const baseName = (n) => n.replace(/^basic /, "");

const keyOf = (/** @type {string} */ base, /** @type {string[]} */ tokens) => `${base}|${[...tokens].sort().join("|")}`;

async function loadProducts() {
  try {
    const stat = await fs.stat(CACHE_FILE);
    if (Date.now() - stat.mtimeMs < DAY) return JSON.parse(await fs.readFile(CACHE_FILE, "utf8"));
  } catch {
    // not cached yet
  }
  const res = await fetch(LIST_URL, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Cardmarket product list download failed: HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("Cardmarket product list is unexpectedly large");
  const data = JSON.parse(text);
  if (!Array.isArray(data?.products)) throw new Error("Cardmarket product list has an unexpected format");
  await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
  await fs.writeFile(CACHE_FILE, text);
  return data;
}

/** @param {unknown[]} raw @returns {Product[]} */
function parseProducts(raw) {
  /** @type {Product[]} */
  const out = [];
  for (const p of raw) {
    const r = /** @type {any} */ (p);
    if (!Number.isInteger(r?.idProduct) || !Number.isInteger(r?.idExpansion) || typeof r?.name !== "string") continue;
    out.push({ idProduct: r.idProduct, idExpansion: r.idExpansion, name: r.name, ...splitProductName(r.name) });
  }
  return out;
}

/**
 * Pairs cards with products of one expansion. Exact name-and-attacks matches first; then, for cards still
 * open, products whose bracket has every one of the card's names plus at most one extra word (Cardmarket adds
 * one to tell otherwise identical cards apart, e.g. "Pikachu [Quick Attack | Electro Ball | BW]").
 * @param {{ row: any, base: string, tokens: string[] }[]} cards
 * @param {Product[]} products unused products of the expansion
 * @returns {Map<any, Product>}
 */
export function pairInExpansion(cards, products) {
  /** @type {Map<any, Product>} */
  const result = new Map();
  const used = new Set();
  // Plain numbers first, then prefixed subsets ("RC5", "SV49", "TG01") in their own order.
  const prefix = (/** @type {{row: any}} */ c) => /^\d/.test(String(c.row.local_id)) ? "" : String(c.row.local_id).replace(/\d.*$/, "");
  const byNumber = (/** @type {{row: any}} */ a, /** @type {{row: any}} */ b) =>
    prefix(a).localeCompare(prefix(b)) ||
    (a.row.sort_number ?? 1e9) - (b.row.sort_number ?? 1e9) ||
    String(a.row.local_id).localeCompare(String(b.row.local_id));

  /** @param {(c: {base: string, tokens: string[]}) => string} cardKey @param {(p: Product) => string[]} productKeys */
  const pass = (cardKey, productKeys) => {
    /** @type {Map<string, Product[]>} */
    const groups = new Map();
    for (const p of products) {
      if (used.has(p.idProduct)) continue;
      for (const k of productKeys(p)) groups.set(k, [...(groups.get(k) ?? []), p]);
    }
    /** @type {Map<string, typeof cards>} */
    const wanted = new Map();
    for (const c of cards) {
      if (result.has(c.row)) continue;
      const k = cardKey(c);
      wanted.set(k, [...(wanted.get(k) ?? []), c]);
    }
    for (const [k, cs] of wanted) {
      const ps = (groups.get(k) ?? []).filter((p) => !used.has(p.idProduct)).sort((a, b) => a.idProduct - b.idProduct);
      if (ps.length < cs.length) continue;
      cs.sort(byNumber).forEach((c, i) => {
        result.set(c.row, ps[i]);
        used.add(ps[i].idProduct);
      });
    }
  };

  pass((c) => keyOf(baseName(c.base), c.tokens), (p) => [keyOf(baseName(p.base), p.tokens)]);
  // A product with one extra bracket word stands for the card without it.
  pass(
    (c) => keyOf(baseName(c.base), c.tokens),
    (p) => (p.tokens.length ? p.tokens.map((_, i) => keyOf(baseName(p.base), p.tokens.filter((__, j) => j !== i))) : []),
  );
  return result;
}

/**
 * @param {{ row: any, card: any }[]} entries every built card row with its TCGdex card (rows are updated in place)
 * @returns {Promise<{ matched: number, dropped: number, wrongCard: number, doubted: number, restored: number, stillMissing: number, sets: string[] }>}
 */
export async function fillCardmarketIds(entries) {
  const products = parseProducts((await loadProducts()).products);
  const byId = new Map(products.map((p) => [p.idProduct, p]));
  /** @type {Map<number, Product[]>} */
  const byExpansion = new Map();
  for (const p of products) {
    if (!JAPANESE_EXPANSIONS.has(p.idExpansion)) byExpansion.set(p.idExpansion, [...(byExpansion.get(p.idExpansion) ?? []), p]);
  }
  let dropped = 0;
  // TCGdex's ids are checked against the product they point to. A different card (another name, or the
  // same name with none of the card's attacks) has its id taken away and is matched again below; if
  // nothing better turns up and the name agreed, the original id is put back.
  /** @type {Map<any, number>} */
  const doubted = new Map();
  let wrongCard = 0;
  for (const e of entries) {
    const p = byId.get(e.row.cardmarket_id);
    if (!p) continue;
    if (JAPANESE_EXPANSIONS.has(p.idExpansion)) {
      e.row.cardmarket_id = null;
      dropped++;
      continue;
    }
    const sameName = baseName(p.base) === baseName(normName(e.card.name ?? ""));
    const ours = cardTokens(e.card);
    const sharesAttack = !ours.length || !p.tokens.length || ours.some((t) => p.tokens.includes(t));
    if (sameName && sharesAttack) continue;
    if (couldBeSameCard(e.card.name ?? "", p)) doubted.set(e.row, p.idProduct);
    else wrongCard++;
    e.row.cardmarket_id = null;
  }

  const taken = new Set(entries.map((e) => e.row.cardmarket_id).filter(Boolean));
  /** @type {Map<string, { row: any, card: any }[]>} */
  const bySet = new Map();
  for (const e of entries) if (e.row.lang === "en") bySet.set(e.row.set_id, [...(bySet.get(e.row.set_id) ?? []), e]);

  let matched = 0;
  /** @type {string[]} */
  const sets = [];
  for (const [setId, setEntries] of bySet) {
    const open = setEntries
      .filter((e) => !e.row.cardmarket_id)
      .map((e) => ({ row: e.row, base: normName(e.card.name ?? ""), tokens: cardTokens(e.card) }));
    if (!open.length) continue;

    const anchors = new Set(setEntries.map((e) => byId.get(e.row.cardmarket_id)?.idExpansion).filter((x) => x !== undefined));
    const candidates = anchors.size ? [...anchors] : [...byExpansion.keys()];

    /** @type {{ exp: number, pairs: Map<any, Product> }[]} */
    const scored = [];
    for (const exp of candidates) {
      const free = (byExpansion.get(exp) ?? []).filter((p) => !taken.has(p.idProduct));
      if (!free.length) continue;
      const pairs = pairInExpansion(open, free);
      if (pairs.size) scored.push({ exp, pairs });
    }
    scored.sort((a, b) => b.pairs.size - a.pairs.size || (byExpansion.get(a.exp)?.length ?? 0) - (byExpansion.get(b.exp)?.length ?? 0));
    const best = scored[0];
    if (!best) continue;
    // Without anchors, the expansion must fit clearly: most of the set, and ahead of the runner-up.
    if (!anchors.size) {
      const runnerUp = scored[1]?.pairs.size ?? 0;
      if (best.pairs.size < Math.max(3, open.length * 0.5) || best.pairs.size <= runnerUp) continue;
    }
    for (const [row, p] of best.pairs) {
      row.cardmarket_id = p.idProduct;
      taken.add(p.idProduct);
      matched++;
    }
    // Anchored sets can spread over several expansions (promos): try the others for what is left.
    if (anchors.size > 1) {
      for (const { exp } of scored.slice(1)) {
        const left = open.filter((c) => !c.row.cardmarket_id);
        if (!left.length) break;
        const free = (byExpansion.get(exp) ?? []).filter((p) => !taken.has(p.idProduct));
        for (const [row, p] of pairInExpansion(left, free)) {
          row.cardmarket_id = p.idProduct;
          taken.add(p.idProduct);
          matched++;
        }
      }
    }
    sets.push(setId);
  }
  let restored = 0;
  for (const [row, id] of doubted) {
    if (row.cardmarket_id || taken.has(id)) continue;
    row.cardmarket_id = id;
    taken.add(id);
    restored++;
  }
  const stillMissing = entries.filter((e) => e.row.lang === "en" && !e.row.cardmarket_id).length;
  return { matched, dropped, wrongCard, doubted: doubted.size, restored, stillMissing, sets };
}
