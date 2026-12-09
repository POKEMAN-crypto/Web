import "server-only";
import { requireUser } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
export type Binder = Tables["binders"]["Row"];

export interface BinderSummary extends Binder {
  card_count: number;
}

export interface SlotCard {
  id: string;
  display_name: string;
  name: string;
  rarity: string | null;
  image_url: string | null;
  image_source: string;
  set_name: string | null;
  has_normal: boolean;
  has_holo: boolean;
  has_reverse: boolean;
  has_first_edition: boolean;
}

export interface FilledSlot {
  page: number;
  slot: number;
  condition: string;
  variant: string;
  card: SlotCard;
}

// All reads run as the signed-in user, so row-level security returns only their
// rows; requireUser() just makes "signed out" a redirect instead of an empty list.

export async function listMyBinders(): Promise<BinderSummary[]> {
  await requireUser("/binders");
  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .select("*, binder_slots(count)")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Loading binders failed: ${error.message}`);

  return data.map(({ binder_slots, ...binder }) => ({ ...binder, card_count: binder_slots[0]?.count ?? 0 }));
}

/** One of the user's binders, or null if it doesn't exist or isn't theirs. */
export async function getMyBinder(binderId: string): Promise<BinderSummary | null> {
  await requireUser(`/binders/${binderId}`);
  const db = await userDb();
  const { data, error } = await db.from("binders").select("*, binder_slots(count)").eq("id", binderId).maybeSingle();
  if (error) throw new Error(`Loading binder failed: ${error.message}`);
  if (!data) return null;
  const { binder_slots, ...binder } = data;
  return { ...binder, card_count: binder_slots[0]?.count ?? 0 };
}

const SLOT_CARD_FIELDS =
  "id, display_name, name, rarity, image_url, image_source, has_normal, has_holo, has_reverse, has_first_edition, set:card_sets(name)";

// PostgREST returns at most 1000 rows per request; a full 12-pocket binder of
// 200 pages holds 2400, so read in pages.
const ROWS_PER_REQUEST = 1000;

/**
 * Every filled pocket of a binder, so the client can turn pages without a
 * round trip. Bounded by the binder's size (at most 200 pages × 12 pockets).
 */
export async function getAllSlots(binderId: string): Promise<FilledSlot[]> {
  const db = await userDb();
  const slots: FilledSlot[] = [];
  for (let from = 0; ; from += ROWS_PER_REQUEST) {
    const { data, error } = await db
      .from("binder_slots")
      .select(`page, slot, condition, variant, card:cards(${SLOT_CARD_FIELDS})`)
      .eq("binder_id", binderId)
      .order("page")
      .order("slot")
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (error) throw new Error(`Loading binder pages failed: ${error.message}`);
    for (const { card, ...slot } of data) {
      if (!card) continue;
      const { set, ...rest } = card;
      slots.push({ ...slot, card: { ...rest, set_name: set?.name ?? null } });
    }
    if (data.length < ROWS_PER_REQUEST) return slots;
  }
}
