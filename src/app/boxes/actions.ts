"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { MAX_CARDS_PER_ADD, parseBinderId as parseId, parseCardId, parseCondition, parseVariant } from "@/lib/binders/model";
import {
  DIVIDER_LABEL_MAX,
  MAX_PER_ROW,
  parseBoxColor,
  parseBoxName,
  parseCopies,
  parseDividerColor,
  parseDividerLabel,
  parseRowCount,
  parseRowIndex,
} from "@/lib/boxes/model";
import { userDb } from "@/lib/supabase/server";

// Every action re-checks the session and runs as that user, so row-level
// security and the database functions decide what it can touch. Inputs are
// validated here for clear messages.

export type BoxResult = { ok: true } | { ok: false; error: string };

const NO_BOX: BoxResult = { ok: false, error: "Box not found." };
const GONE: BoxResult = { ok: false, error: "That isn't in the box anymore. Reload the page." };

function failure(error: { code?: string; message: string }, fallback: string): { ok: false; error: string } {
  // Our own database messages are written for users; constraint names are not.
  if (error.code === "23514" && !/violates/i.test(error.message)) return { ok: false, error: error.message };
  console.error("[boxes]", error.code, error.message);
  return { ok: false, error: fallback };
}

// The generated types mark every SQL function argument as required; these
// functions take null for "any row" and "at the back", so null is passed as is.
const nullable = <T,>(value: T | null) => value as T;

// ---------------------------------------------------------------------------
// Boxes
// ---------------------------------------------------------------------------

interface BoxDetails {
  name: string;
  color: string;
  rowCount: number;
}

function parseDetails(input: BoxDetails): { name: string; color: string; row_count: number } | string {
  const name = parseBoxName(input?.name);
  const color = parseBoxColor(input?.color);
  const rows = parseRowCount(input?.rowCount);
  if (!name) return "Give the box a name (up to 60 characters).";
  if (!color || !rows) return "Choose a color and the number of rows.";
  return { name, color, row_count: rows };
}

export async function createBox(input: BoxDetails): Promise<BoxResult> {
  await requireUser("/collection");
  const details = parseDetails(input);
  if (typeof details === "string") return { ok: false, error: details };
  const db = await userDb();
  const { data, error } = await db.from("bulk_boxes").insert(details).select("id").single();
  if (error) return failure(error, "Couldn't create the box. Please try again.");
  redirect(`/boxes/${data.id}`);
}

export async function updateBox(boxIdInput: string, input: BoxDetails): Promise<BoxResult> {
  const boxId = parseId(boxIdInput);
  if (!boxId) return NO_BOX;
  await requireUser(`/boxes/${boxId}`);
  const details = parseDetails(input);
  if (typeof details === "string") return { ok: false, error: details };
  const db = await userDb();
  const { data, error } = await db.from("bulk_boxes").update(details).eq("id", boxId).select("id");
  if (error) return failure(error, "Couldn't save the changes.");
  if (data.length === 0) return NO_BOX;
  refresh();
  return { ok: true };
}

export async function deleteBox(boxIdInput: string): Promise<BoxResult> {
  const boxId = parseId(boxIdInput);
  if (!boxId) return NO_BOX;
  await requireUser(`/boxes/${boxId}`);
  const db = await userDb();
  const { data, error } = await db.from("bulk_boxes").delete().eq("id", boxId).select("id");
  if (error) return failure(error, "Couldn't delete the box.");
  if (data.length === 0) return NO_BOX;
  redirect("/collection");
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

/** Puts cards at the back of a row, or (row null) throws them in anywhere. */
export async function addCards(input: {
  boxId: string;
  row: number | null;
  condition: string;
  cards: { cardId: string; variant: string; count: number }[];
}): Promise<BoxResult> {
  const boxId = parseId(input?.boxId);
  if (!boxId) return NO_BOX;
  await requireUser(`/boxes/${boxId}`);
  const row = input.row === null ? null : parseRowIndex(input.row);
  if (row === null && input.row !== null) return { ok: false, error: "That row doesn't exist." };
  const condition = parseCondition(input.condition);
  if (!condition) return { ok: false, error: "Choose a condition." };
  if (!Array.isArray(input.cards) || input.cards.length < 1) return { ok: false, error: "Choose at least one card." };
  if (input.cards.length > MAX_CARDS_PER_ADD) return { ok: false, error: `Pick at most ${MAX_CARDS_PER_ADD} different cards at a time.` };

  const cards: { card_id: string; variant: string; condition: string; count: number }[] = [];
  let total = 0;
  for (const c of input.cards) {
    const cardId = parseCardId(c?.cardId);
    const variant = parseVariant(c?.variant);
    const count = parseCopies(c?.count);
    if (!cardId || !variant || !count) return { ok: false, error: "One of the cards isn't valid. Search again and retry." };
    cards.push({ card_id: cardId, variant, condition, count });
    total += count;
  }
  if (total > MAX_PER_ROW) return { ok: false, error: `Add at most ${MAX_PER_ROW} cards at a time.` };

  const db = await userDb();
  const { error } = await db.rpc("add_bulk_cards", { p_box: boxId, p_row: nullable(row), p_cards: cards });
  if (error) return failure(error, "Couldn't add the cards. Please try again.");
  refresh();
  return { ok: true };
}

export async function updateCard(itemIdInput: string, input: { condition: string; variant: string }): Promise<BoxResult> {
  await requireUser("/collection");
  const id = parseId(itemIdInput);
  const condition = parseCondition(input?.condition);
  const variant = parseVariant(input?.variant);
  if (!id || !condition || !variant) return { ok: false, error: "Choose a condition and a version." };
  const db = await userDb();
  const { data, error } = await db.from("bulk_box_items").update({ condition, variant }).eq("id", id).eq("kind", "card").select("id");
  if (error) return failure(error, "Couldn't save the change.");
  refresh();
  return data.length ? { ok: true } : GONE;
}

// ---------------------------------------------------------------------------
// Dividers
// ---------------------------------------------------------------------------

/** Adds a divider in front of item `before`, or at the back of the row (null). */
export async function addDivider(input: {
  boxId: string;
  row: number;
  before: string | null;
  label: string;
  color: string;
}): Promise<BoxResult> {
  const boxId = parseId(input?.boxId);
  if (!boxId) return NO_BOX;
  await requireUser(`/boxes/${boxId}`);
  const row = parseRowIndex(input.row);
  const before = input.before === null ? null : parseId(input.before);
  const label = parseDividerLabel(input.label);
  const color = parseDividerColor(input.color);
  if (row === null || (input.before !== null && !before)) return { ok: false, error: "Choose where the divider goes." };
  if (label === null) return { ok: false, error: `Divider text can be up to ${DIVIDER_LABEL_MAX} characters.` };
  if (!color) return { ok: false, error: "Choose a color." };
  const db = await userDb();
  const { error } = await db.rpc("add_bulk_divider", { p_box: boxId, p_row: row, p_before: nullable(before), p_label: label, p_color: color });
  if (error) return failure(error, "Couldn't add the divider. Please try again.");
  refresh();
  return { ok: true };
}

export async function updateDivider(itemIdInput: string, input: { label: string; color: string }): Promise<BoxResult> {
  await requireUser("/collection");
  const id = parseId(itemIdInput);
  const label = parseDividerLabel(input?.label);
  const color = parseDividerColor(input?.color);
  if (!id) return GONE;
  if (label === null) return { ok: false, error: `Divider text can be up to ${DIVIDER_LABEL_MAX} characters.` };
  if (!color) return { ok: false, error: "Choose a color." };
  const db = await userDb();
  const { data, error } = await db.from("bulk_box_items").update({ label, color }).eq("id", id).eq("kind", "divider").select("id");
  if (error) return failure(error, "Couldn't save the divider.");
  refresh();
  return data.length ? { ok: true } : GONE;
}

// ---------------------------------------------------------------------------
// Either
// ---------------------------------------------------------------------------

/** Moves a card or divider in front of item `before`, or to the back of the row (null). */
export async function moveBoxItem(itemIdInput: string, rowInput: number, beforeInput: string | null): Promise<BoxResult> {
  await requireUser("/collection");
  const id = parseId(itemIdInput);
  const row = parseRowIndex(rowInput);
  const before = beforeInput === null ? null : parseId(beforeInput);
  if (!id || row === null || (beforeInput !== null && !before)) return GONE;
  const db = await userDb();
  const { error } = await db.rpc("move_bulk_item", { p_item: id, p_row: row, p_before: nullable(before) });
  refresh();
  return error ? failure(error, "Couldn't move it. Please try again.") : { ok: true };
}

/** Takes a card or divider out of its box. */
export async function removeBoxItem(itemIdInput: string): Promise<BoxResult> {
  await requireUser("/collection");
  const id = parseId(itemIdInput);
  if (!id) return GONE;
  const db = await userDb();
  const { error } = await db.from("bulk_box_items").delete().eq("id", id);
  if (error) return failure(error, "Couldn't take it out. Please try again.");
  refresh();
  return { ok: true };
}
