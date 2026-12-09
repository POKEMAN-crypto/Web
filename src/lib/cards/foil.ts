/**
 * Which foil effect a card gets in the inspector:
 * - "holo": shine on the artwork window (classic Holo Rares, holo variants)
 * - "reverse": shine on everything except the artwork window (Reverse Holo)
 * - "full": textured foil over the whole card (ultra rares, full arts, rainbow, gold…)
 * - "none": plain card
 */
export type Foil = "none" | "holo" | "reverse" | "full";

/** Rarities printed as full-card foil (textured or full art). Spellings as stored in the catalogue. */
const FULL_FOIL_RARITIES = new Set([
  "Ultra Rare",
  "Secret Rare",
  "Illustration Rare",
  "Special Illustration Rare",
  "Hyper Rare",
  "Mega Hyper Rare",
  "Mega Attack Rare",
  "Shiny Ultra Rare",
  "Full Art Trainer",
  "Radiant Rare",
  "Amazing Rare",
  "ACE SPEC Rare",
  "LEGEND",
  "Classic Collection",
  "Black White Rare",
  "RGB Rare",
  "Futuristic Rare",
  "Holo Rare VMAX",
  "Holo Rare VSTAR",
  "Shiny Rare VMAX",
]);

/** Rarities that are always holo (artwork window), whatever the variant flags say. */
const HOLO_RARITIES = new Set([
  "Holo Rare",
  "Holo Rare V",
  "Rare Holo LV.X",
  "Double Rare",
  "Shiny Rare",
  "Shiny Rare V",
  "Rare PRIME",
  "Pikachu Rare",
]);

export interface FoilInput {
  rarity: string | null;
  has_normal: boolean;
  has_holo: boolean;
}

/**
 * @param variant the copy's variant when known (a binder pocket); omit for the
 *   card itself (catalogue pages), where the most typical printing is shown.
 */
export function foilFor(card: FoilInput, variant?: string): Foil {
  if (variant === "reverse") return "reverse";
  if (card.rarity && FULL_FOIL_RARITIES.has(card.rarity)) return "full";
  if (variant === "holo") return "holo";
  if (variant === "normal") return "none";
  if (card.rarity && HOLO_RARITIES.has(card.rarity)) return "holo";
  // No variant known (or 1st Edition): a card that only exists as a holo is one.
  return card.has_holo && !card.has_normal ? "holo" : "none";
}
