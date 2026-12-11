import "server-only";
import { requireUser } from "@/lib/auth";
import type { SlotCard } from "@/lib/binders/queries";
import type { CardPrice } from "@/lib/prices/model";
import { getPrices } from "@/lib/prices/queries";
import { userDb } from "@/lib/supabase/server";
import type { BoxItem } from "./model";

// Boxes are private: row-level security limits every read to the owner.

export interface BoxSummary {
  id: string;
  name: string;
  color: string;
  row_count: number;
  card_count: number;
}

const ITEMS_PER_REQUEST = 1000;
const CARDS_PER_REQUEST = 150;
const CARD_FIELDS =
  "id, display_name, name, rarity, image_url, image_hd_url, image_source, has_normal, has_holo, has_reverse, has_first_edition, cardmarket_id, set:card_sets(name)";

/** The signed-in user's boxes, newest first. */
export async function listMyBoxes(): Promise<BoxSummary[]> {
  const user = await requireUser("/collection");
  const db = await userDb();
  const { data, error } = await db
    .from("bulk_boxes")
    .select("id, name, color, row_count, bulk_box_items(count)")
    .eq("owner_id", user.id)
    .eq("bulk_box_items.kind", "card")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Loading bulk boxes failed: ${error.message}`);
  return data.map(({ bulk_box_items, ...box }) => ({ ...box, card_count: bulk_box_items[0]?.count ?? 0 }));
}

export interface BoxContents {
  id: string;
  name: string;
  color: string;
  row_count: number;
  /** Each row's items front to back. */
  items: BoxItem[];
  /** Every card in the box, by id. */
  cards: Record<string, SlotCard>;
  /** Cardmarket prices, by product number. */
  prices: Record<number, CardPrice>;
}

/** One of the user's boxes with everything in it, or null if it doesn't exist or isn't theirs. */
export async function getMyBox(boxId: string): Promise<BoxContents | null> {
  await requireUser(`/boxes/${boxId}`);
  const db = await userDb();
  const { data: box, error } = await db.from("bulk_boxes").select("id, name, color, row_count").eq("id", boxId).maybeSingle();
  if (error) throw new Error(`Loading the box failed: ${error.message}`);
  if (!box) return null;

  const items: BoxItem[] = [];
  for (let from = 0; ; from += ITEMS_PER_REQUEST) {
    const { data, error: itemsError } = await db
      .from("bulk_box_items")
      .select("id, row_index, kind, card_id, condition, variant, label, color")
      .eq("box_id", boxId)
      .order("row_index")
      .order("position")
      .order("id")
      .range(from, from + ITEMS_PER_REQUEST - 1);
    if (itemsError) throw new Error(`Loading the box failed: ${itemsError.message}`);
    for (const i of data) {
      if (i.kind === "divider") items.push({ id: i.id, kind: "divider", row: i.row_index, label: i.label ?? "", color: i.color ?? "white" });
      else if (i.card_id) {
        items.push({ id: i.id, kind: "card", row: i.row_index, cardId: i.card_id, condition: i.condition ?? "NM", variant: i.variant ?? "normal" });
      }
    }
    if (data.length < ITEMS_PER_REQUEST) break;
  }

  const ids = [...new Set(items.flatMap((i) => (i.kind === "card" ? [i.cardId] : [])))];
  const batches = Array.from({ length: Math.ceil(ids.length / CARDS_PER_REQUEST) }, (_, n) => ids.slice(n * CARDS_PER_REQUEST, (n + 1) * CARDS_PER_REQUEST));
  const loaded = await Promise.all(batches.map((batch) => db.from("cards").select(CARD_FIELDS).in("id", batch)));
  const cards: Record<string, SlotCard> = {};
  for (const { data, error: cardsError } of loaded) {
    if (cardsError) throw new Error(`Loading cards failed: ${cardsError.message}`);
    for (const { set, ...card } of data) cards[card.id] = { ...card, set_name: set?.name ?? null };
  }
  const prices: Record<number, CardPrice> = {};
  for (const price of await getPrices(Object.values(cards).flatMap((c) => c.cardmarket_id ?? []))) prices[price.cardmarket_id] = price;
  return { ...box, items, cards, prices };
}
