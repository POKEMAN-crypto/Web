import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public-client";
import type { Database } from "@/lib/supabase/database.types";
import { tokenizeQuery } from "./normalize.mjs";
import { CATALOGUE_TAG, SEARCH_PAGE_SIZE, type CardLang } from "./constants";

type Tables = Database["public"]["Tables"];
export type CardSet = Tables["card_sets"]["Row"];
export type Card = Tables["cards"]["Row"];
export type CardSearchResult = Database["public"]["Functions"]["search_cards"]["Returns"][number];

/** Card fields needed to draw a tile in a grid. */
export type CardTileData = Pick<
  Card,
  "id" | "lang" | "local_id" | "name" | "display_name" | "rarity" | "image_url" | "image_source" | "has_normal" | "has_holo" | "has_reverse" | "has_first_edition"
> & { set_name: string };

export interface SearchPage {
  results: CardSearchResult[];
  hasMore: boolean;
}

/** Search the catalogue. Results for identical queries are cached for an hour. */
export async function searchCards(query: string, lang: CardLang | null, page: number): Promise<SearchPage> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_TAG);

  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return { results: [], hasMore: false };

  // Ask for one extra row to learn whether another page exists without counting.
  const { data, error } = await publicDb().rpc("search_cards", {
    p_tokens: tokens,
    p_lang: lang ?? undefined,
    p_limit: SEARCH_PAGE_SIZE + 1,
    p_offset: (page - 1) * SEARCH_PAGE_SIZE,
  });
  if (error) throw new Error(`Card search failed: ${error.message}`);

  return { results: data.slice(0, SEARCH_PAGE_SIZE), hasMore: data.length > SEARCH_PAGE_SIZE };
}

/** All sets for a language, newest first. */
export async function listSets(lang: CardLang): Promise<CardSet[]> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOGUE_TAG);

  const { data, error } = await publicDb()
    .from("card_sets")
    .select("*")
    .eq("lang", lang)
    .order("release_date", { ascending: false, nullsFirst: false })
    .order("name");
  if (error) throw new Error(`Loading sets failed: ${error.message}`);
  return data;
}

/** Most recently released sets, for the home page. */
export async function latestSets(lang: CardLang, limit: number): Promise<CardSet[]> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOGUE_TAG);

  const { data, error } = await publicDb()
    .from("card_sets")
    .select("*")
    .eq("lang", lang)
    .not("release_date", "is", null)
    .order("release_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Loading latest sets failed: ${error.message}`);
  return data;
}

export interface SetWithCards {
  set: CardSet;
  cards: CardTileData[];
}

/** One set and every card in it, in collector-number order. */
export async function getSetWithCards(lang: CardLang, tcgdexSetId: string): Promise<SetWithCards | null> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOGUE_TAG);

  const db = publicDb();
  const setId = `${lang}:${tcgdexSetId}`;
  const { data: set, error: setError } = await db.from("card_sets").select("*").eq("id", setId).maybeSingle();
  if (setError) throw new Error(`Loading set failed: ${setError.message}`);
  if (!set) return null;

  const { data: cards, error: cardsError } = await db
    .from("cards")
    .select("id, lang, local_id, name, display_name, rarity, image_url, image_source, has_normal, has_holo, has_reverse, has_first_edition")
    .eq("set_id", setId)
    .order("sort_number", { ascending: true, nullsFirst: false })
    .order("local_id")
    .limit(1000);
  if (cardsError) throw new Error(`Loading cards failed: ${cardsError.message}`);

  return { set, cards: cards.map((c) => ({ ...c, set_name: set.name })) };
}

export interface CardWithSet {
  card: Card;
  set: CardSet;
}

/** A single card with its set. */
export async function getCard(lang: CardLang, tcgdexCardId: string): Promise<CardWithSet | null> {
  "use cache";
  cacheLife("days");
  cacheTag(CATALOGUE_TAG);

  const db = publicDb();
  const { data: card, error } = await db.from("cards").select("*").eq("id", `${lang}:${tcgdexCardId}`).maybeSingle();
  if (error) throw new Error(`Loading card failed: ${error.message}`);
  if (!card) return null;

  const { data: set, error: setError } = await db.from("card_sets").select("*").eq("id", card.set_id).single();
  if (setError) throw new Error(`Loading card set failed: ${setError.message}`);
  return { card, set };
}
