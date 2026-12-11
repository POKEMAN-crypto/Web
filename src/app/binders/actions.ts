"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  DEFAULT_CONDITION,
  DEFAULT_PAGE_COUNT,
  MAX_CARDS_PER_ADD,
  MAX_PAGE_COUNT,
  PAGES_PER_ADD,
  parseBinderId,
  parseBinderName,
  parseCardId,
  parseCondition,
  parseCoverColor,
  parseBadgePosition,
  parseCoverDesign,
  parseIndex,
  parsePockets,
  parseSetId,
  parseSleeve,
  parseVariant,
  placeCards,
} from "@/lib/binders/model";
import { randomBytes } from "node:crypto";
import { parseUsername } from "@/lib/profiles/model";
import { getProfileByUsername } from "@/lib/profiles/queries";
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
  await requireUser("/collection");
  const rawName = String(formData.get("name") ?? "");
  const name = parseBinderName(rawName);
  const pockets = parsePockets(formData.get("pockets"));
  const cover = parseCoverColor(formData.get("cover_color"));
  const design = parseCoverDesign(formData.get("cover_design") ?? "none");
  if (!name) return { error: "Give the binder a name (up to 60 characters).", values: { name: rawName } };
  if (!pockets || !cover || !design) return { error: "Choose a layout, a cover colour and a design.", values: { name } };

  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .insert({ name, pockets, cover_color: cover, cover_design: design, page_count: DEFAULT_PAGE_COUNT })
    .select("id")
    .single();
  if (error) return { error: userMessage(error, "Couldn't create the binder. Please try again."), values: { name } };

  redirect(`/binders/${data.id}`);
}

export async function updateBinder(binderIdInput: string, input: { name: string; coverColor: string; coverDesign: string }): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);
  const name = parseBinderName(input.name);
  const cover = parseCoverColor(input.coverColor);
  const design = parseCoverDesign(input.coverDesign);
  if (!name) return { ok: false, error: "Give the binder a name (up to 60 characters)." };
  if (!cover) return { ok: false, error: "Choose a cover colour." };
  if (!design) return { ok: false, error: "Choose a cover design." };

  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .update({ name, cover_color: cover, cover_design: design })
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
  redirect("/collection");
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
  sleeve: string;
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
  const sleeve = parseSleeve(input.sleeve);
  if (page === null || slot === null) return { ok: false, error: "That pocket doesn't exist." };
  if (!cardId) return { ok: false, error: "Choose a card." };
  if (!condition) return { ok: false, error: "Choose a condition." };
  if (!variant) return { ok: false, error: "Choose a variant." };
  if (!sleeve) return { ok: false, error: "Choose a sleeve." };

  const db = await userDb();
  const { error } = await db
    .from("binder_slots")
    .upsert({ binder_id: binderId, page, slot, card_id: cardId, condition, variant, sleeve }, { onConflict: "binder_id,page,slot" });
  if (error) return { ok: false, error: userMessage(error, "Couldn't save the card. Please try again.") };
  refresh();
  return { ok: true };
}

/**
 * Puts several cards in at once: from the chosen pocket onwards into empty
 * pockets (then earlier gaps, then new pages), all with one condition and a
 * clear sleeve. One insert, so either all go in or none do.
 */
export async function putCards(input: {
  binderId: string;
  page: number;
  slot: number;
  condition: string;
  cards: { cardId: string; variant: string }[];
}): Promise<ActionResult & { placed?: number }> {
  const binderId = parseBinderId(input.binderId);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);

  const page = parseIndex(input.page, MAX_PAGE_COUNT);
  const slot = parseIndex(input.slot, 12);
  const condition = parseCondition(input.condition);
  if (page === null || slot === null) return { ok: false, error: "That pocket doesn't exist." };
  if (!condition) return { ok: false, error: "Choose a condition." };
  if (!Array.isArray(input.cards) || input.cards.length === 0) return { ok: false, error: "Choose at least one card." };
  if (input.cards.length > MAX_CARDS_PER_ADD) return { ok: false, error: `Add at most ${MAX_CARDS_PER_ADD} cards at a time.` };
  const cards: { card_id: string; variant: string }[] = [];
  for (const c of input.cards) {
    const cardId = parseCardId(c?.cardId);
    const variant = parseVariant(c?.variant);
    if (!cardId || !variant) return { ok: false, error: "One of the cards isn't valid. Search again and retry." };
    cards.push({ card_id: cardId, variant });
  }

  const db = await userDb();
  const { data: binder, error: binderError } = await db
    .from("binders")
    .select("pockets, page_count, goal_set_id")
    .eq("id", binderId)
    .maybeSingle();
  if (binderError) return { ok: false, error: userMessage(binderError, "Couldn't add the cards. Please try again.") };
  if (!binder) return { ok: false, error: "Binder not found." };
  if (binder.goal_set_id) return { ok: false, error: "In a Master Set binder each pocket takes only its own card." };

  const filled = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("binder_slots").select("page, slot").eq("binder_id", binderId).order("page").order("slot").range(from, from + 999);
    if (error) return { ok: false, error: userMessage(error, "Couldn't add the cards. Please try again.") };
    for (const s of data) filled.add(`${s.page}:${s.slot}`);
    if (data.length < 1000) break;
  }

  const placement = placeCards(filled, { pockets: binder.pockets, pageCount: binder.page_count }, { page, slot }, cards.length);
  if (!placement) return { ok: false, error: `There's no room for ${cards.length} more cards in this binder.` };
  if (placement.pageCount > binder.page_count) {
    const { error } = await db.from("binders").update({ page_count: placement.pageCount }).eq("id", binderId);
    if (error) return { ok: false, error: userMessage(error, "Couldn't add pages for the cards.") };
  }

  const rows = cards.map((c, i) => ({ binder_id: binderId, ...placement.pockets[i], ...c, condition }));
  const { error } = await db.from("binder_slots").insert(rows);
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Some pockets were filled meanwhile. Please try again." };
    return { ok: false, error: userMessage(error, "Couldn't add the cards. Please try again.") };
  }
  refresh();
  return { ok: true, placed: rows.length };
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

// ---------------------------------------------------------------------------
// Sharing
// ---------------------------------------------------------------------------

/** Public binders are listed on the owner's profile and anyone can view them. */
export async function setBinderPublic(binderIdInput: string, isPublic: boolean): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId || typeof isPublic !== "boolean") return { ok: false, error: "Binder not found." };
  const user = await requireUser(`/binders/${binderId}`);

  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .update({ is_public: isPublic })
    .eq("id", binderId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessage(error, "Couldn't change who can see this binder.") };
  if (data.length === 0) return { ok: false, error: "Binder not found." };
  refresh();
  return { ok: true };
}

/** Shares a binder with another collector by username; it appears under their "Shared with me". */
export async function shareWithUser(binderIdInput: string, usernameInput: string): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);
  const username = parseUsername(usernameInput);
  if (!username) return { ok: false, error: "Enter a username, like @collector." };

  const person = await getProfileByUsername(username);
  if (!person) return { ok: false, error: `No collector is called @${username}.` };

  const db = await userDb();
  const { error } = await db.from("binder_shares").insert({ binder_id: binderId, user_id: person.id });
  if (error) {
    if (error.code === "23505") return { ok: false, error: `Already shared with @${username}.` };
    return { ok: false, error: userMessage(error, "Couldn't share the binder.") };
  }
  refresh();
  return { ok: true };
}

/** The owner stops sharing with someone, or a recipient removes a binder from their list. */
export async function removeShare(binderIdInput: string, userIdInput: string | null): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  const user = await requireUser(`/binders/${binderId}`);
  const userId = userIdInput === null ? user.id : parseBinderId(userIdInput);
  if (!userId) return { ok: false, error: "That person wasn't found." };

  const db = await userDb();
  const { error } = await db.from("binder_shares").delete().match({ binder_id: binderId, user_id: userId });
  if (error) return { ok: false, error: userMessage(error, "Couldn't stop sharing.") };
  if (userIdInput === null) redirect("/collection");
  refresh();
  return { ok: true };
}

/** 16 random bytes: unguessable, 22 URL-safe characters. */
const newLinkToken = () => randomBytes(16).toString("base64url");

/** Turns on the binder's share link, or gives it a new one (the old link stops working). */
export async function setShareLink(binderIdInput: string, mode: "create" | "reset" | "off"): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId || !["create", "reset", "off"].includes(mode)) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);

  const db = await userDb();
  const { error } =
    mode === "off"
      ? await db.from("binder_links").delete().eq("binder_id", binderId)
      : mode === "reset"
        ? await db.from("binder_links").update({ token: newLinkToken() }).eq("binder_id", binderId)
        : await db.from("binder_links").insert({ binder_id: binderId, token: newLinkToken() });
  // Creating a link that already exists is fine: the binder keeps its link.
  if (error && !(mode === "create" && error.code === "23505")) {
    return { ok: false, error: userMessage(error, "Couldn't change the share link.") };
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Master Sets and badges
// ---------------------------------------------------------------------------

/** Creates the user's Master Set binder for a set (or finds the one they have) and opens it. */
export async function startMasterSet(setIdInput: string, returnTo: string): Promise<ActionResult> {
  const setId = parseSetId(setIdInput);
  if (!setId) return { ok: false, error: "Set not found." };
  await requireUser(returnTo);
  const db = await userDb();
  const { data, error } = await db.rpc("start_master_set", { p_set_id: setId });
  if (error) return { ok: false, error: userMessage(error, "Couldn't start the Master Set. Please try again.") };
  redirect(`/binders/${data}`);
}

/**
 * Puts every missing card of a Master Set binder in its pocket, Near Mint in a clear sleeve,
 * as one insert: it all goes in or nothing does. Filled pockets are left alone.
 */
export async function fillMasterSet(binderIdInput: string): Promise<ActionResult> {
  const binderId = parseBinderId(binderIdInput);
  if (!binderId) return { ok: false, error: "Binder not found." };
  await requireUser(`/binders/${binderId}`);
  const db = await userDb();

  // A Master Set has at most 200 pages of 9 pockets, so both lists fit in two reads.
  const read = async <T,>(query: (from: number) => PromiseLike<{ data: T[] | null; error: DbError | null }>) => {
    const rows: T[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await query(from);
      if (error || !data) return null;
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  };
  const [targets, filled] = await Promise.all([
    read((from) =>
      db.from("binder_targets").select("page, slot, card_id, variant").eq("binder_id", binderId).order("page").order("slot").range(from, from + 999),
    ),
    read((from) => db.from("binder_slots").select("page, slot").eq("binder_id", binderId).order("page").order("slot").range(from, from + 999)),
  ]);
  if (!targets || !filled) return { ok: false, error: "Couldn't fill the binder. Please try again." };
  if (targets.length === 0) return { ok: false, error: "Only Master Set binders can be filled." };

  const taken = new Set(filled.map((s) => `${s.page}:${s.slot}`));
  const missing = targets
    .filter((t) => !taken.has(`${t.page}:${t.slot}`))
    .map((t) => ({ binder_id: binderId, page: t.page, slot: t.slot, card_id: t.card_id, variant: t.variant, condition: DEFAULT_CONDITION }));
  if (missing.length > 0) {
    // ignoreDuplicates: a pocket filled meanwhile (another tab) keeps its card.
    const { error } = await db.from("binder_slots").upsert(missing, { onConflict: "binder_id,page,slot", ignoreDuplicates: true });
    if (error) return { ok: false, error: userMessage(error, "Couldn't fill the binder. Please try again.") };
  }
  refresh();
  return { ok: true };
}

/** Moves a badge on a binder's cover; x and y are fractions of the cover. */
export async function moveBadge(input: { binderId: string; badgeId: string; x: number; y: number }): Promise<ActionResult> {
  const binderId = parseBinderId(input.binderId);
  const badgeId = parseBinderId(input.badgeId); // also a uuid
  const x = parseBadgePosition(input.x);
  const y = parseBadgePosition(input.y);
  if (!binderId || !badgeId || x === null || y === null) return { ok: false, error: "Couldn't move the badge." };
  await requireUser(`/binders/${binderId}`);
  const db = await userDb();
  const { data, error } = await db
    .from("binder_badges")
    .update({ x, y })
    .eq("user_badge_id", badgeId)
    .eq("binder_id", binderId)
    .select("user_badge_id");
  if (error) return { ok: false, error: userMessage(error, "Couldn't move the badge.") };
  if (data.length === 0) return { ok: false, error: "Badge not found." };
  refresh();
  return { ok: true };
}
