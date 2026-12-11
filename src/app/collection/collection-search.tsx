"use client";

import { CardFinder } from "@/components/search/card-finder";

/** Finds a card in one's binders and boxes, and in binders shared with one. */
export function CollectionSearch() {
  return (
    <CardFinder
      label="Search your collection"
      placeholder="Find a card in your collection"
      none={(q) => `You don't have a card called “${q}” yet.`}
    />
  );
}
