// Shared by the import script (plain Node) and the app, so both normalize text identically.

const MAX_TOKENS = 8;

/**
 * Lowercases, strips Latin diacritics (Pokémon → pokemon), folds full-width
 * characters, and collapses punctuation to single spaces. Japanese kana keep
 * their voicing marks.
 * @param {string} input
 * @returns {string}
 */
export function normalizeText(input) {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

/**
 * Card number for exact matching: "006" → "6", "TG01" → "tg01".
 * @param {string} localId
 * @returns {string}
 */
export function normalizeNumber(localId) {
  const lower = localId.trim().toLowerCase();
  return /^\d+$/.test(lower) ? String(Number(lower)) : lower;
}

/**
 * Splits a search query into at most 8 normalized tokens.
 * "Slaking (RS 012/109)" → ["slaking", "rs", "12"]
 * @param {string} query
 * @returns {string[]}
 */
export function tokenizeQuery(query) {
  const withoutTotals = query.replace(/(\d+)\s*\/\s*\d+/g, "$1");
  const tokens = normalizeText(withoutTotals)
    .split(" ")
    .filter(Boolean)
    .map((t) => (/^\d+$/.test(t) ? String(Number(t)) : t));
  return [...new Set(tokens)].slice(0, MAX_TOKENS);
}

/**
 * Cardmarket-style product name: "Slaking (RS 12)". Without a set code the
 * number alone is shown and the set name is displayed separately.
 * @param {string} name
 * @param {string | null | undefined} setCode
 * @param {string} localId
 * @returns {string}
 */
export function buildDisplayName(name, setCode, localId) {
  return setCode ? `${name} (${setCode} ${localId})` : `${name} (${localId})`;
}
