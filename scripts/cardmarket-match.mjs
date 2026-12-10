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
  const names = [...(card.abilities ?? []), ...(card.attacks ?? [])].map((x) => (typeof x?.name === "string" ? normName(x.name) : ""));
  return names.filter(Boolean);
}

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

  pass((c) => keyOf(c.base, c.tokens), (p) => [keyOf(p.base, p.tokens)]);
  // A product with one extra bracket word stands for the card without it.
  pass(
    (c) => keyOf(c.base, c.tokens),
    (p) => (p.tokens.length ? p.tokens.map((_, i) => keyOf(p.base, p.tokens.filter((__, j) => j !== i))) : []),
  );
  return result;
}

/**
 * @param {{ row: any, card: any }[]} entries every built card row with its TCGdex card (rows are updated in place)
 * @returns {Promise<{ matched: number, stillMissing: number, sets: string[] }>}
 */
export async function fillCardmarketIds(entries) {
  const products = parseProducts((await loadProducts()).products);
  const byId = new Map(products.map((p) => [p.idProduct, p]));
  /** @type {Map<number, Product[]>} */
  const byExpansion = new Map();
  for (const p of products) byExpansion.set(p.idExpansion, [...(byExpansion.get(p.idExpansion) ?? []), p]);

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
  const stillMissing = entries.filter((e) => e.row.lang === "en" && !e.row.cardmarket_id).length;
  return { matched, stillMissing, sets };
}
