"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  DEFAULT_PAGE_COUNT,
  MAX_PAGE_COUNT,
  PAGES_PER_ADD,
  parseBinderId,
  parseBinderName,
  parseCardId,
  parseCondition,
  parseCoverColor,
  parseIndex,
  parsePockets,
  parseVariant,
} from "@/lib/binders/model";
import { userDb } from "@/lib/supabase/server";

// Every action re-checks the session (requireUser) and runs as that user, so
// row-level security decides which binders it can touch. Inputs are validated
// here for clear messages; the database enforces the same rules.

export type ActionResult = { ok: true } | { ok: false; error: string };

interface DbError {
  code?: string;
  message: string;
}

/** Turns a database error into a message safe and useful to show the user. */
function userMessage(error: DbError, fallback: string): string {
  // Our own trigger messages are written for users; constraint names are not.
  if (error.code === "23514" && !/violates/i.test(error.message)) return error.message;
  if (error.code === "42501") return "You can't change this binder.";
  console.error("[binders]", error.code, error.message);
  return fallback;
}

// ---------------------------------------------------------------------------
// Binders
// ---------------------------------------------------------------------------

export type CreateBinderState = { error: string | null; values?: { name: string } };

export async function createBinder(_prev: CreateBinderState, formData: FormData): Promise<CreateBinderState> {
  await requireUser("/binders");
  const rawName = String(formData.get("name") ?? "");
  const name = parseBinderName(rawName);
  const pockets = parsePockets(formData.get("pockets"));
  const cover = parseCoverColor(formData.get("cover_color"));
  if (!name) return { error: "Give the binder a name (up to 60 characters).", values: { name: rawName } };
  if (!pockets || !cover) return { error: "Choose a layout and a cover colour.", values: { name } };

  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .insert({ name, pockets, cover_color: cover, page_count: DEFAULT_PAGE_COUNT })
    .select("id")
    .single();
  if (error) return { error: userMessage(error, "Couldn't create the binder. Please try again."), values: { name } };

  redirect(`/binders/${data.id}`);
}

export async function updateBinder(binderIdInput: string, input: { name: string; coverColor: string }): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);
  const name = parseBinderName(input.name);
  const cover = parseCoverColor(input.coverColor);
  if (!name) return { ok: false, error: "Give the binder a name (up to 60 characters)." };
  if (!cover) return { ok: false, error: "Choose a cover colour." };

  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .update({ name, cover_color: cover })
    .eq("id", binderId)
    .select("id");
  if (error) return { ok: false, error: userMessage(error, "Couldn't save the changes.") };
  if (data.length === 0) return { ok: false, error: "Binder not found." };
  refresh();
  return { ok: true };
}

export async function addPages(binderIdInput: string): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);

  const db = await userDb();
  const { data: binder, error: readError } = await db.from("binders").select("page_count").eq("id", binderId).maybeSingle();
  if (readError) return { ok: false, error: userMessage(readError, "Couldn't add pages.") };
  if (!binder) return { ok: false, error: "Binder not found." };
  if (binder.page_count >= MAX_PAGE_COUNT) return { ok: false, error: `A binder can have at most ${MAX_PAGE_COUNT} pages.` };

  const { error } = await db
    .from("binders")
    .update({ page_count: Math.min(binder.page_count + PAGES_PER_ADD, MAX_PAGE_COUNT) })
    .eq("id", binderId);
  if (error) return { ok: false, error: userMessage(error, "Couldn't add pages.") };
  refresh();
  return { ok: true };
}

export async function deleteBinder(binderIdInput: string): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);

  const db = await userDb();
  const { data, error } = await db.from("binders").delete().eq("id", binderId).select("id");
  if (error) return { ok: false, error: userMessage(error, "Couldn't delete the binder.") };
  if (data.length === 0) return { ok: false, error: "Binder not found." };
  redirect("/binders");
}

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

export interface PutCardInput {
  binderId: string;
  page: number;
  slot: number;
  cardId: string;
  condition: string;
  variant: string;
}

/** Puts a card in a pocket, replacing whatever was there. */
export async function putCard(input: PutCardInput): Promise<ActionResult> {
  const binderId = parseBinderId(input.binderId);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);

  const page = parseIndex(input.page, MAX_PAGE_COUNT);
  const slot = parseIndex(input.slot, 12);
  const cardId = parseCardId(input.cardId);
  const condition = parseCondition(input.condition);
  const variant = parseVariant(input.variant);
  if (page === null || slot === null) return { ok: false, error: "That pocket doesn't exist." };
  if (!cardId) return { ok: false, error: "Choose a card." };
  if (!condition) return { ok: false, error: "Choose a condition." };
  if (!variant) return { ok: false, error: "Choose a variant." };

  const db = await userDb();
  const { error } = await db
    .from("binder_slots")
    .upsert({ binder_id: binderId, page, slot, card_id: cardId, condition, variant }, { onConflict: "binder_id,page,slot" });
  if (error) return { ok: false, error: userMessage(error, "Couldn't save the card. Please try again.") };
  refresh();
  return { ok: true };
}

export async function clearSlot(input: { binderId: string; page: number; slot: number }): Promise<ActionResult> {
  const binderId = parseBinderId(input.binderId);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);
  const page = parseIndex(input.page, MAX_PAGE_COUNT);
  const slot = parseIndex(input.slot, 12);
  if (page === null || slot === null) return { ok: false, error: "That pocket doesn't exist." };

  const db = await userDb();
  const { error } = await db.from("binder_slots").delete().match({ binder_id: binderId, page, slot });
  if (error) return { ok: false, error: userMessage(error, "Couldn't remove the card.") };
  refresh();
  return { ok: true };
}

export interface MoveCardInput {
  binderId: string;
  from: { page: number; slot: number };
  to: { page: number; slot: number };
}

/** Moves a card to another pocket; if that pocket holds a card, the two swap places. */
export async function moveCard(input: MoveCardInput): Promise<ActionResult> {
  const binderId = parseBinderId(input.binderId);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);

  const fromPage = parseIndex(input.from?.page, MAX_PAGE_COUNT);
  const fromSlot = parseIndex(input.from?.slot, 12);
  const toPage = parseIndex(input.to?.page, MAX_PAGE_COUNT);
  const toSlot = parseIndex(input.to?.slot, 12);
  if (fromPage === null || fromSlot === null || toPage === null || toSlot === null) {
    return { ok: false, error: "That pocket doesn't exist." };
  }

  const db = await userDb();
  const { error } = await db.rpc("move_binder_card", {
    p_binder: binderId,
    p_from_page: fromPage,
    p_from_slot: fromSlot,
    p_to_page: toPage,
    p_to_slot: toSlot,
  });
  if (error) return { ok: false, error: userMessage(error, "Couldn't move the card. Please try again.") };
  refresh();
  return { ok: true };
}
