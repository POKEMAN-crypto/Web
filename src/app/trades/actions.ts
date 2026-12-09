"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { parseBinderId } from "@/lib/binders/model";
import { parseUsername } from "@/lib/profiles/model";
import { getProfileByUsername } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";
import { parsePocketList, parseTradeId, type PocketKey } from "@/lib/trades/model";

// Each action re-checks the session and calls a database function that runs
// every rule again (ownership, visibility, limits) and makes the change in one
// transaction. Inputs are checked here first for clear messages.

export type TradeActionResult = { ok: true } | { ok: false; error: string };

interface DbError {
  code?: string;
  message: string;
}

function userMessage(error: DbError, fallback: string): string {
  // Our database functions raise messages written for users.
  if ((error.code === "23514" || error.code === "42501") && !/violates|permission denied/i.test(error.message)) return error.message;
  console.error("[trades]", error.code, error.message);
  return fallback;
}

// The generated types mark every SQL function argument as required text; these
// functions take null for "no binder" (no cards to receive), so null is passed as is.
const nullableUuid = (value: string | null) => value as string;

const toJson = (list: PocketKey[]) => list.map((p) => ({ binder_id: p.binderId, page: p.page, slot: p.slot }));

export async function sendTradeOffer(input: {
  to: string;
  give: string[];
  ask: string[];
  receiveBinderId: string | null;
}): Promise<TradeActionResult> {
  await requireUser("/trades");
  const username = parseUsername(input.to);
  const give = parsePocketList(input.give);
  const ask = parsePocketList(input.ask);
  if (!username || !give || !ask) return { ok: false, error: "That offer isn't valid. Reload the page and try again." };
  if (give.length + ask.length === 0) return { ok: false, error: "Pick at least one card to give or to ask for." };
  const receiveBinderId = ask.length ? parseBinderId(input.receiveBinderId) : null;
  if (ask.length && !receiveBinderId) return { ok: false, error: "Choose a binder for the cards you get." };

  const recipient = await getProfileByUsername(username);
  if (!recipient) return { ok: false, error: "That collector doesn't exist anymore." };

  const db = await userDb();
  const { error } = await db.rpc("create_trade", {
    p_recipient: recipient.id,
    p_offer: toJson(give),
    p_request: toJson(ask),
    p_receive_binder: nullableUuid(receiveBinderId),
  });
  if (error) return { ok: false, error: userMessage(error, "Couldn't send the offer. Please try again.") };
  refresh();
  return { ok: true };
}

export async function answerTradeOffer(tradeIdInput: string, accept: boolean, binderIdInput: string | null): Promise<TradeActionResult> {
  await requireUser("/trades");
  const tradeId = parseTradeId(tradeIdInput);
  if (!tradeId) return { ok: false, error: "Trade offer not found." };
  const binderId = binderIdInput ? parseBinderId(binderIdInput) : null;

  const db = await userDb();
  const { error } = await db.rpc("respond_to_trade", { p_trade: tradeId, p_accept: accept === true, p_binder: nullableUuid(binderId) });
  if (error) return { ok: false, error: userMessage(error, accept ? "Couldn't accept the offer. Please try again." : "Couldn't decline the offer. Please try again.") };
  refresh();
  return { ok: true };
}

export async function cancelTradeOffer(tradeIdInput: string): Promise<TradeActionResult> {
  await requireUser("/trades");
  const tradeId = parseTradeId(tradeIdInput);
  if (!tradeId) return { ok: false, error: "Trade offer not found." };
  const db = await userDb();
  const { error } = await db.rpc("cancel_trade", { p_trade: tradeId });
  if (error) return { ok: false, error: userMessage(error, "Couldn't cancel the offer. Please try again.") };
  refresh();
  return { ok: true };
}
