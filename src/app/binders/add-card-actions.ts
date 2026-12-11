"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import {
  MAX_PAGE_COUNT,
  availableVariants,
  parseBinderId,
  parseCardId,
  parseCondition,
  parseVariant,
  placeCards,
  type Variant,
} from "@/lib/binders/model";
import { userDb } from "@/lib/supabase/server";

// Adding a card to a binder from wherever the card is seen (sets, search, its
// own page). Runs as the user, so row-level security applies as everywhere.

export interface BinderChoice {
  id: string;
  name: string;
  coverColor: string;
  /** A Master Set binder of the card's set: the card goes in its own pocket. */
  isGoal: boolean;
}

export interface AddCardOptions {
  binders: BinderChoice[];
  variants: Variant[];
}

/** Where the signed-in user can put a card; null if signed out. */
export async function addCardOptions(cardIdInput: string): Promise<AddCardOptions | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const cardId = parseCardId(cardIdInput);
  if (!cardId) return { binders: [], variants: [] };
  const db = await userDb();
  const [card, binders] = await Promise.all([
    db.from("cards").select("set_id, has_normal, has_holo, has_reverse, has_first_edition").eq("id", cardId).maybeSingle(),
    db.from("binders").select("id, name, cover_color, goal_set_id").eq("owner_id", user.id).order("created_at", { ascending: false }),
  ]);
  if (card.error || binders.error || !card.data) throw new Error("Loading binders failed.");
  const setId = card.data.set_id;
  return {
    variants: availableVariants(card.data),
    // Another set's Master Set binder has no pocket for this card.
    binders: binders.data
      .filter((b) => !b.goal_set_id || b.goal_set_id === setId)
      .map((b) => ({ id: b.id, name: b.name, coverColor: b.cover_color, isGoal: b.goal_set_id !== null })),
  };
}

export type AddCardResult = { ok: true; page: number; slot: number } | { ok: false; error: string };

const fail = (error: string): AddCardResult => ({ ok: false, error });

/** Puts a card in a binder's first empty pocket, or a Master Set binder's pocket for it. */
export async function addCardToBinder(input: { binderId: string; cardId: string; variant: string; condition: string }): Promise<AddCardResult> {
  const user = await getCurrentUser();
  if (!user) return fail("You're signed out. Sign in and try again.");
  const binderId = parseBinderId(input?.binderId);
  const cardId = parseCardId(input?.cardId);
  const variant = parseVariant(input?.variant);
  const condition = parseCondition(input?.condition);
  if (!binderId || !cardId || !variant || !condition) return fail("Choose a binder, a version and a condition.");

  const db = await userDb();
  const { data: binder, error: binderError } = await db
    .from("binders")
    .select("pockets, page_count, goal_set_id")
    .eq("id", binderId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (binderError) return fail("Couldn't add the card. Please try again.");
  if (!binder) return fail("Binder not found.");

  let pocket: { page: number; slot: number };
  if (binder.goal_set_id) {
    const { data: target, error } = await db
      .from("binder_targets")
      .select("page, slot")
      .match({ binder_id: binderId, card_id: cardId, variant })
      .limit(1)
      .maybeSingle();
    if (error) return fail("Couldn't add the card. Please try again.");
    if (!target) return fail("This Master Set has no pocket for that version.");
    pocket = target;
  } else {
    const filled = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from("binder_slots").select("page, slot").eq("binder_id", binderId).order("page").order("slot").range(from, from + 999);
      if (error) return fail("Couldn't add the card. Please try again.");
      for (const s of data) filled.add(`${s.page}:${s.slot}`);
      if (data.length < 1000) break;
    }
    const placement = placeCards(filled, { pockets: binder.pockets, pageCount: binder.page_count }, { page: 0, slot: 0 }, 1);
    if (!placement) return fail(`This binder is full (${MAX_PAGE_COUNT} pages).`);
    if (placement.pageCount > binder.page_count) {
      const { error } = await db.from("binders").update({ page_count: placement.pageCount }).eq("id", binderId);
      if (error) return fail("Couldn't add a page for the card.");
    }
    pocket = placement.pockets[0];
  }

  const { error } = await db.from("binder_slots").insert({ binder_id: binderId, ...pocket, card_id: cardId, variant, condition });
  if (error) {
    if (error.code === "23505") {
      return fail(binder.goal_set_id ? "You already have that version in your Master Set." : "That pocket was just filled. Please try again.");
    }
    console.error("[add card]", error.code, error.message);
    return fail("Couldn't add the card. Please try again.");
  }
  refresh();
  return { ok: true, ...pocket };
}
