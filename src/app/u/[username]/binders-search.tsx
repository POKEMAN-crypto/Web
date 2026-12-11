"use client";

import { CardFinder } from "@/components/search/card-finder";

/** Finds a card in a collector's public binders (`name` is whose, if not one's own); picking it opens the binder at the card. */
export function BindersSearch({ username, name }: { username: string; name: string | null }) {
  return (
    <CardFinder
      of={username}
      label={name ? `Search ${name}’s binders` : "Search your public binders"}
      placeholder={name ? `Find a card in ${name}’s binders` : "Find a card in your public binders"}
      none={(q) => `No card called “${q}” in these binders.`}
    />
  );
}
