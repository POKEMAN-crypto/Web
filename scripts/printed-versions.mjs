// Which versions of a card were printed (normal, holo, reverse, 1st edition).
//
// TCGdex's `variants` flags are unreliable both ways: they count promo-only
// versions (cosmos holos from blisters, league and staff stamps) as if they came
// in packs, and they leave out nearly every reverse holo of the XY and Sun & Moon
// eras. Master Sets need the real list, so it is built from three facts that
// come with each card:
//   1. TCGplayer's listing (pricing.tcgplayer): one entry per version it sells.
//      Most reliable for English cards, but it lists Base Set 1st Editions and
//      pattern reverse holos (Poké Ball, Energy...) as separate products, and
//      some holo-only cards also show sales under "normal".
//   2. TCGdex's detailed versions (variants_detailed), ignoring promo foils and
//      stamps: adds those 1st Editions and pattern reverses back.
//   3. The plain flags: only for cards neither of the above describes.
// Then two set-level corrections, using the set's release date and its other cards:
//   - Reverse holos began with Legendary Collection (May 2002). Earlier sets get
//     none, unless TCGplayer and TCGdex both list one (six Southern Islands cards).
//   - A card TCGplayer doesn't list at all (common in some EX-era sets, Generations,
//     Hidden Fates) gets a reverse when nearly every listed card of its rarity in
//     the set has one, unless it's a kind of card never printed as a reverse:
//     basic Energy, Pokémon-ex/EX/GX/V..., Gold Stars, Prism Stars, and numbered
//     subsets such as Radiant Collection or Trainer Gallery.

/** Foil patterns that never came in booster packs. */
const PROMO_FOILS = new Set(["cosmos", "league", "player-reward", "professor-program", "mirror", "starlight"]);
/** Stamps printed on the ordinary pack version (EX-era reverse holos carry the set logo). */
const PACK_STAMPS = new Set(["set-logo"]);
/** TCGplayer price keys → our version names. */
const TCGPLAYER_VERSIONS = {
  normal: "normal",
  unlimited: "normal",
  holofoil: "holo",
  "unlimited-holofoil": "holo",
  "reverse-holofoil": "reverse",
  "1st-edition": "first_edition",
  "1st-edition-holofoil": "first_edition",
};
const DETAIL_TYPES = { normal: "normal", holo: "holo", reverse: "reverse", metal: "holo" };

/**
 * Pack versions from TCGdex's detailed list, plus which reverses exist only as a foil pattern.
 * @param {any} card
 */
function detailedVersions(card) {
  /** @type {Set<string>} */
  const versions = new Set();
  let patternReverse = false;
  let plainReverse = false;
  for (const v of Array.isArray(card.variants_detailed) ? card.variants_detailed : []) {
    if ((v.size ?? "standard") !== "standard") continue;
    if (v.foil && PROMO_FOILS.has(v.foil)) continue;
    const stamps = [].concat(v.stamp ?? []);
    if (stamps.length === 1 && stamps[0] === "1st-edition") {
      versions.add("first_edition");
      continue;
    }
    if (stamps.some((s) => !PACK_STAMPS.has(s))) continue;
    const type = DETAIL_TYPES[v.type];
    if (!type) continue;
    versions.add(type);
    if (type === "reverse") {
      if (v.foil) patternReverse = true;
      else plainReverse = true;
    }
  }
  return { versions, patternOnlyReverse: patternReverse && !plainReverse };
}

/** First day of Legendary Collection, the first English set with reverse holos. */
const FIRST_REVERSE_SET = "2002-05-24";
/** Share of a rarity's listed cards that must have a reverse before an unlisted one inherits it. */
const INHERIT_SHARE = 0.9;
/** Card kinds never printed as a reverse holo. */
const NO_REVERSE_NAME = /\b(ex|EX|GX|V|VMAX|VSTAR|BREAK|LV\.X|Prime|LEGEND)\b|☆|◇|\bStar\b/;
/** Numbered subsets (Radiant Collection, Shiny Legends, Trainer/Galarian Gallery, Shiny Vault...) and alternate entries. */
const SUBSET_NUMBER = /^[A-Za-z]+\d|\d[a-z]$/;

/**
 * How often each rarity in a set has a reverse holo, among cards TCGplayer lists.
 * @param {any[]} cards
 * @returns {Map<string, { listed: number, reverse: number }>}
 */
export function reverseStats(cards) {
  const stats = new Map();
  for (const card of cards) {
    const listing = card?.pricing?.tcgplayer;
    if (!listing || typeof listing !== "object") continue;
    const key = card.rarity ?? "";
    const s = stats.get(key) ?? { listed: 0, reverse: 0 };
    s.listed++;
    if (listing["reverse-holofoil"]) s.reverse++;
    stats.set(key, s);
  }
  return stats;
}

/** @param {any} card */
function canBeReverse(card) {
  if (card.category === "Energy" && card.energyType === "Normal") return false; // basic Energy
  return !NO_REVERSE_NAME.test(String(card.name ?? "")) && !SUBSET_NUMBER.test(String(card.localId ?? ""));
}

/**
 * @param {string} lang
 * @param {any} card
 * @param {{ releaseDate: string | null, stats: ReturnType<typeof reverseStats> }} [set]
 * @returns {{ has_normal: boolean, has_holo: boolean, has_reverse: boolean, has_first_edition: boolean }}
 */
export function printedVersions(lang, card, set) {
  const versions = baseVersions(lang, card);
  if (lang === "en" && set?.releaseDate) {
    const listing = card.pricing?.tcgplayer;
    if (set.releaseDate < FIRST_REVERSE_SET) {
      const bothList = Boolean(listing?.["reverse-holofoil"]) && detailedVersions(card).versions.has("reverse");
      if (!bothList) versions.delete("reverse");
    } else if (!listing && !versions.has("reverse") && canBeReverse(card)) {
      const s = set.stats.get(card.rarity ?? "");
      if (s && s.listed >= 3 && s.reverse / s.listed >= INHERIT_SHARE) versions.add("reverse");
    }
  }
  return {
    has_normal: versions.has("normal"),
    has_holo: versions.has("holo"),
    has_reverse: versions.has("reverse"),
    has_first_edition: versions.has("first_edition"),
  };
}

/**
 * @param {string} lang
 * @param {any} card
 * @returns {Set<string>}
 */
function baseVersions(lang, card) {
  const detailed = detailedVersions(card);
  const listing = card.pricing?.tcgplayer;
  /** @type {Set<string>} */
  let versions;
  if (lang === "en" && listing && typeof listing === "object") {
    versions = new Set(Object.keys(listing).map((k) => TCGPLAYER_VERSIONS[k]).filter(Boolean));
    // Holos sold under the "normal" printing (EX-era Pokémon-ex, Call of Legends shinies).
    if (versions.has("holo") && detailed.versions.has("holo") && !detailed.versions.has("normal")) versions.delete("normal");
    if (detailed.versions.has("first_edition")) versions.add("first_edition");
    if (detailed.patternOnlyReverse) versions.add("reverse");
  }
  if (!versions?.size) versions = detailed.versions;
  if (!versions.size) {
    const flags = card.variants ?? {};
    versions = new Set(
      [flags.normal && "normal", flags.holo && "holo", flags.reverse && "reverse", flags.firstEdition && "first_edition"].filter(Boolean),
    );
  }
  return versions;
}
