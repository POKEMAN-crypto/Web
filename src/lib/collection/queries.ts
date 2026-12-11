import "server-only";
import { listSharedWithMe } from "@/lib/binders/queries";
import { userDb } from "@/lib/supabase/server";
import { searchWords, type CollectionHit } from "./model";

const MOST = 60;

type Db = Awaited<ReturnType<typeof userDb>>;

/** LIKE pattern for text containing a word; its wildcards stand for themselves. */
const pattern = (word: string) => `%${word.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Cards in binders whose name has every word. */
async function cardsInBinders(db: Db, binderIds: string[], words: string[]): Promise<CollectionHit[]> {
  if (binderIds.length === 0) return [];
  let query = db
    .from("binder_slots")
    .select("page, slot, variant, condition, card:cards!inner(display_name, image_url, image_source), binder:binders!inner(id, name)")
    .in("binder_id", binderIds);
  for (const word of words) query = query.ilike("card.display_name", pattern(word));
  const { data, error } = await query.order("page").order("slot").limit(MOST);
  if (error) throw new Error(`Searching binders failed: ${error.message}`);
  return data.map((s) => ({
    key: `${s.binder.id}:${s.page}:${s.slot}`,
    name: s.card.display_name,
    imageUrl: s.card.image_url,
    imageSource: s.card.image_source,
    variant: s.variant,
    condition: s.condition,
    place: "binder",
    placeName: s.binder.name,
    spot: `Page ${s.page + 1}`,
    href: `/binders/${s.binder.id}?find=${s.page + 1}-${s.slot + 1}`,
  }));
}

/** Cards in the user's bulk boxes whose name has every word. */
async function cardsInBoxes(db: Db, userId: string, words: string[]): Promise<CollectionHit[]> {
  let query = db
    .from("bulk_box_items")
    .select("id, row_index, variant, condition, card:cards!inner(display_name, image_url, image_source), box:bulk_boxes!inner(id, name, owner_id)")
    .eq("box.owner_id", userId)
    .eq("kind", "card");
  for (const word of words) query = query.ilike("card.display_name", pattern(word));
  const { data, error } = await query.order("row_index").order("position").limit(MOST);
  if (error) throw new Error(`Searching boxes failed: ${error.message}`);
  return data.map((i) => ({
    key: i.id,
    name: i.card.display_name,
    imageUrl: i.card.image_url,
    imageSource: i.card.image_source,
    variant: i.variant ?? "normal",
    condition: i.condition ?? "NM",
    place: "box",
    placeName: i.box.name,
    spot: `Row ${i.row_index + 1}`,
    href: `/boxes/${i.box.id}?find=${i.id}`,
  }));
}

/** The user's cards, in their binders and bulk boxes, and those in binders shared with them. */
export async function searchCollection(userId: string, query: string): Promise<CollectionHit[]> {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const db = await userDb();
  const [own, shared] = await Promise.all([db.from("binders").select("id").eq("owner_id", userId), listSharedWithMe()]);
  if (own.error) throw new Error(`Searching binders failed: ${own.error.message}`);
  const ids = [...own.data, ...shared].map((b) => b.id);
  const found = await Promise.all([cardsInBinders(db, ids, words), cardsInBoxes(db, userId, words)]);
  return found.flat().slice(0, MOST);
}

/** Cards in a collector's public binders. */
export async function searchPublicBinders(ownerId: string, query: string): Promise<CollectionHit[]> {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const db = await userDb();
  const { data, error } = await db.from("binders").select("id").eq("owner_id", ownerId).eq("is_public", true);
  if (error) throw new Error(`Searching binders failed: ${error.message}`);
  const ids = data.map((b) => b.id);
  return cardsInBinders(db, ids, words);
}
