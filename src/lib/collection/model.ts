/** A card found in someone's own collection, and where it is. */
export interface CollectionHit {
  key: string;
  name: string;
  imageUrl: string | null;
  imageSource: string;
  variant: string;
  condition: string;
  place: "binder" | "box";
  placeName: string;
  /** "Page 4" or "Row 2". */
  spot: string;
  /** Opens the place at the card. */
  href: string;
}

/** The words of a search, for matching one by one. */
export function searchWords(query: string): string[] {
  return plain(query)
    .split(/[\s,()]+/)
    .filter(Boolean)
    .slice(0, 8);
}

/** Lowercase, without accents. */
export function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** A pocket in a link ("4-2" is page 4, pocket 2), or null. */
export function parseFind(value: unknown, pageCount: number, pockets: number): { page: number; slot: number } | null {
  const m = typeof value === "string" ? /^(\d{1,3})-(\d{1,2})$/.exec(value) : null;
  if (!m) return null;
  const page = Number(m[1]) - 1;
  const slot = Number(m[2]) - 1;
  return page >= 0 && page < pageCount && slot >= 0 && slot < pockets ? { page, slot } : null;
}
