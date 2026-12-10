import "server-only";
import { requireUser } from "@/lib/auth";
import type { SlotCard } from "@/lib/binders/queries";
import { getProfilesById } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";
import type { TradeableCard, Trade, TradeCard, TradeStatus } from "./model";

// Reads run as the signed-in user: row-level security limits trades to the
// ones they sent or received, and pockets to binders they may see.

const CARD_FIELDS =
  "id, display_name, name, rarity, image_url, image_hd_url, image_source, has_normal, has_holo, has_reverse, has_first_edition, cardmarket_id, set:card_sets(name)";

type CardRow = Omit<SlotCard, "set_name"> & { set: { name: string } | null };

function toSlotCard({ set, ...card }: CardRow): SlotCard {
  return { ...card, set_name: set?.name ?? null };
}

const ROWS_PER_REQUEST = 1000;
/** Enough for every card of a big collection, while bounding the page size. */
const MAX_TRADEABLE = 5000;

/**
 * The cards in a person's binders the signed-in user can see: all of them for
 * their own, public and shared binders for someone else's. Grouped by binder.
 */
export async function getTradeableCards(ownerId: string): Promise<TradeableCard[]> {
  const db = await userDb();
  const out: TradeableCard[] = [];
  for (let from = 0; from < MAX_TRADEABLE; from += ROWS_PER_REQUEST) {
    const { data, error } = await db
      .from("binder_slots")
      .select(`binder_id, page, slot, condition, variant, sleeve, binder:binders!inner(name, owner_id, created_at), card:cards(${CARD_FIELDS})`)
      .eq("binder.owner_id", ownerId)
      .order("binder_id")
      .order("page")
      .order("slot")
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (error) throw new Error(`Loading cards failed: ${error.message}`);
    for (const row of data) {
      if (!row.card || !row.binder) continue;
      out.push({
        binderId: row.binder_id,
        binderName: row.binder.name,
        page: row.page,
        slot: row.slot,
        condition: row.condition,
        variant: row.variant,
        sleeve: row.sleeve,
        card: toSlotCard(row.card),
      });
    }
    if (data.length < ROWS_PER_REQUEST) break;
  }
  return out;
}

export interface BinderChoice {
  id: string;
  name: string;
  free: number;
}

/** The signed-in user's binders that can take traded cards (not Master Sets), newest first. */
export async function getReceivingBinders(): Promise<BinderChoice[]> {
  const user = await requireUser("/trades");
  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .select("id, name, pockets, binder_slots(count)")
    .eq("owner_id", user.id)
    .is("goal_set_id", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Loading binders failed: ${error.message}`);
  // A binder grows to 200 pages when a trade needs room.
  return data.map((b) => ({ id: b.id, name: b.name, free: 200 * b.pockets - (b.binder_slots[0]?.count ?? 0) }));
}

const STATUSES: readonly TradeStatus[] = ["pending", "accepted", "declined", "cancelled"];
const parseStatus = (v: string): TradeStatus => (STATUSES as readonly string[]).includes(v) ? (v as TradeStatus) : "cancelled";

const TRADE_FIELDS = `id, sender_id, recipient_id, status, created_at, responded_at, items:trade_items(position, from_sender, condition, variant, sleeve, card:cards(${CARD_FIELDS}))` as const;

/** The signed-in user's trades, sent and received, newest first (the latest 100). */
export async function listMyTrades(): Promise<Trade[]> {
  const user = await requireUser("/trades");
  const db = await userDb();
  const { data, error } = await db
    .from("trades")
    .select(TRADE_FIELDS)
    .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Loading trades failed: ${error.message}`);
  return toTrades(user.id, data);
}

/** Particular trades of the signed-in user (others are left out by row-level security). */
export async function getTradesById(userId: string, ids: string[]): Promise<Map<string, Trade>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const db = await userDb();
  const { data, error } = await db.from("trades").select(TRADE_FIELDS).in("id", unique);
  if (error) throw new Error(`Loading trades failed: ${error.message}`);
  return new Map((await toTrades(userId, data)).map((t) => [t.id, t]));
}

type TradeRow = {
  id: string;
  sender_id: string;
  recipient_id: string;
  status: string;
  created_at: string;
  responded_at: string | null;
  items: { position: number; from_sender: boolean; condition: string; variant: string; sleeve: string; card: CardRow | null }[];
};

async function toTrades(userId: string, rows: TradeRow[]): Promise<Trade[]> {
  const profiles = await getProfilesById(rows.map((t) => (t.sender_id === userId ? t.recipient_id : t.sender_id)));
  return rows.map((t) => {
    const outgoing = t.sender_id === userId;
    const partnerId = outgoing ? t.recipient_id : t.sender_id;
    const partner = profiles.get(partnerId);
    const items = [...t.items].sort((a, b) => a.position - b.position);
    const toCard = (i: (typeof items)[number]): TradeCard[] =>
      i.card ? [{ condition: i.condition, variant: i.variant, sleeve: i.sleeve, card: toSlotCard(i.card) }] : [];
    return {
      id: t.id,
      status: parseStatus(t.status),
      createdAt: t.created_at,
      respondedAt: t.responded_at,
      outgoing,
      partner: { id: partnerId, username: partner?.username ?? null, displayName: partner?.display_name ?? null },
      gives: items.filter((i) => i.from_sender).flatMap(toCard),
      asks: items.filter((i) => !i.from_sender).flatMap(toCard),
    };
  });
}

/** How many offers are waiting for the signed-in user's answer (for the header). */
export async function countIncomingOffers(userId: string): Promise<number> {
  const db = await userDb();
  const { count, error } = await db
    .from("trades")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    .eq("status", "pending");
  if (error) {
    console.error("[trades] counting offers failed:", error.message);
    return 0;
  }
  return count ?? 0;
}
