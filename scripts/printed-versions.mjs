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

/**
 * @param {string} lang
 * @param {any} card
 * @returns {{ has_normal: boolean, has_holo: boolean, has_reverse: boolean, has_first_edition: boolean }}
 */
export function printedVersions(lang, card) {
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
  return {
    has_normal: versions.has("normal"),
    has_holo: versions.has("holo"),
    has_reverse: versions.has("reverse"),
    has_first_edition: versions.has("first_edition"),
  };
}
