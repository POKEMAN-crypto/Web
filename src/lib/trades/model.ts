import type { SlotCard } from "@/lib/binders/queries";

/** At most this many cards on each side of a trade (the database enforces the same). */
export const MAX_TRADE_CARDS = 20;

export type TradeStatus = "pending" | "accepted" | "declined" | "cancelled";

/** A pocket in a binder: where a card in a trade comes from. */
export interface PocketKey {
  binderId: string;
  page: number;
  slot: number;
}

/** A card someone could put in a trade: a filled pocket of one of their binders. */
export interface TradeableCard extends PocketKey {
  binderName: string;
  condition: string;
  variant: string;
  sleeve: string;
  card: SlotCard;
}

export interface TradeCard {
  condition: string;
  variant: string;
  sleeve: string;
  card: SlotCard;
}

export interface Trade {
  id: string;
  status: TradeStatus;
  createdAt: string;
  respondedAt: string | null;
  /** True when the signed-in user sent it. */
  outgoing: boolean;
  /** The other person. */
  partner: { id: string; username: string | null; displayName: string | null };
  /** Cards the sender gives. */
  gives: TradeCard[];
  /** Cards the sender asks for. */
  asks: TradeCard[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "binderId:page:slot", as used in links and forms. */
export function pocketKey(p: PocketKey): string {
  return `${p.binderId}:${p.page}:${p.slot}`;
}

export function parsePocketKey(value: unknown): PocketKey | null {
  if (typeof value !== "string") return null;
  const [binderId, page, slot, ...rest] = value.split(":");
  if (rest.length || !binderId || !UUID.test(binderId) || !/^\d{1,3}$/.test(page ?? "") || !/^\d{1,2}$/.test(slot ?? "")) return null;
  const p = Number(page);
  const s = Number(slot);
  if (p > 199 || s > 11) return null;
  return { binderId: binderId.toLowerCase(), page: p, slot: s };
}

/** Up to `max` distinct pockets from untrusted input; null if any entry is invalid or there are too many. */
export function parsePocketList(value: unknown, max = MAX_TRADE_CARDS): PocketKey[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const seen = new Set<string>();
  const out: PocketKey[] = [];
  for (const v of value) {
    const p = parsePocketKey(v);
    if (!p) return null;
    const k = pocketKey(p);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

export function parseTradeId(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
}

export function statusLabel(status: TradeStatus): string {
  return { pending: "Waiting for an answer", accepted: "Accepted", declined: "Declined", cancelled: "Cancelled" }[status];
}
