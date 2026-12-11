import "server-only";
import { userDb } from "@/lib/supabase/server";
import { searchWords, type CollectionHit } from "./model";

const MOST = 60;

/** The user's cards, in their binders and bulk boxes, whose name has every word of the search. */
export async function searchCollection(userId: string, query: string): Promise<CollectionHit[]> {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const db = await userDb();

  let inBinders = db
    .from("binder_slots")
    .select("page, slot, variant, condition, card:cards!inner(display_name, image_url, image_source), binder:binders!inner(id, name, owner_id)")
    .eq("binder.owner_id", userId);
  let inBoxes = db
    .from("bulk_box_items")
    .select("id, row_index, variant, condition, card:cards!inner(display_name, image_url, image_source), box:bulk_boxes!inner(id, name, owner_id)")
    .eq("box.owner_id", userId)
    .eq("kind", "card");
  for (const word of words) {
    // LIKE's wildcards stand for themselves.
    const pattern = `%${word.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    inBinders = inBinders.ilike("card.display_name", pattern);
    inBoxes = inBoxes.ilike("card.display_name", pattern);
  }
  const [binders, boxes] = await Promise.all([inBinders.order("page").order("slot").limit(MOST), inBoxes.order("row_index").order("position").limit(MOST)]);
  if (binders.error) throw new Error(`Searching binders failed: ${binders.error.message}`);
  if (boxes.error) throw new Error(`Searching boxes failed: ${boxes.error.message}`);

  return [
    ...binders.data.map((s): CollectionHit => ({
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
    })),
    ...boxes.data.map((i): CollectionHit => ({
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
    })),
  ].slice(0, MOST);
}
