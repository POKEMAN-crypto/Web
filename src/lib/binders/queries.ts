import "server-only";
import { getCurrentUser, requireUser } from "@/lib/auth";
import type { BadgeSet } from "@/lib/badges/model";
import { BADGE_SET_FIELDS, badgeSet } from "@/lib/badges/queries";
import type { ProfileSummary, PublicProfile } from "@/lib/profiles/model";
import { getProfilesById } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
export type Binder = Tables["binders"]["Row"];

export interface BinderSummary extends Binder {
  card_count: number;
  /** Pockets a Master Set binder needs filled; 0 for ordinary binders. */
  goal_count: number;
  /** Badges placed on its front cover. */
  badges: PlacedBadge[];
}

// Binder rows with their filled-pocket and target counts.
const SUMMARY = `*, binder_slots(count), binder_targets(count), binder_badges(user_badge_id, x, y, earned:user_badges(badge_code, set:card_sets(${BADGE_SET_FIELDS})))` as const;
type CountedRow = Binder & {
  binder_slots: { count: number }[];
  binder_targets: { count: number }[];
  binder_badges: { user_badge_id: string; x: number; y: number; earned: { badge_code: string; set: Parameters<typeof badgeSet>[0] } | null }[];
};

function summarize({ binder_slots, binder_targets, binder_badges, ...binder }: CountedRow): BinderSummary {
  return {
    ...binder,
    card_count: binder_slots[0]?.count ?? 0,
    goal_count: binder_targets[0]?.count ?? 0,
    badges: binder_badges.flatMap((b) => (b.earned ? [{ id: b.user_badge_id, badge: b.earned.badge_code, set: badgeSet(b.earned.set), x: b.x, y: b.y }] : [])),
  };
}

export interface SlotCard {
  id: string;
  display_name: string;
  name: string;
  rarity: string | null;
  image_url: string | null;
  image_hd_url: string | null;
  image_source: string;
  set_name: string | null;
  has_normal: boolean;
  has_holo: boolean;
  has_reverse: boolean;
  has_first_edition: boolean;
  /** Cardmarket product number, for prices and links. */
  cardmarket_id: number | null;
}

export interface FilledSlot {
  page: number;
  slot: number;
  condition: string;
  variant: string;
  sleeve: string;
  card: SlotCard;
}

// Reads run as the visitor, so row-level security decides what they may see:
// their own binders, public binders, and binders shared with them. Queries for
// "my" binders therefore also filter on the owner.

export async function listMyBinders(): Promise<BinderSummary[]> {
  const user = await requireUser("/collection");
  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .select(SUMMARY)
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Loading binders failed: ${error.message}`);

  return data.map(summarize);
}

/** One of the user's binders, or null if it doesn't exist or isn't theirs. */
export async function getMyBinder(binderId: string): Promise<BinderSummary | null> {
  const user = await requireUser(`/binders/${binderId}`);
  const binder = await getVisibleBinder(binderId);
  return binder && binder.owner_id === user.id ? binder : null;
}

/** A binder the visitor may see (theirs, public, or shared with them), or null. */
export async function getVisibleBinder(binderId: string): Promise<BinderSummary | null> {
  const db = await userDb();
  const { data, error } = await db.from("binders").select(SUMMARY).eq("id", binderId).maybeSingle();
  if (error) throw new Error(`Loading binder failed: ${error.message}`);
  return data ? summarize(data) : null;
}

export interface BinderWithOwner extends BinderSummary {
  owner: PublicProfile | null;
}

/** A user's public binders, newest first, for their profile. */
export async function listPublicBinders(ownerId: string): Promise<BinderSummary[]> {
  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .select(SUMMARY)
    .eq("owner_id", ownerId)
    .eq("is_public", true)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Loading binders failed: ${error.message}`);
  return data.map(summarize);
}

/** Binders other people shared with the signed-in user, most recent share first. */
export async function listSharedWithMe(): Promise<BinderWithOwner[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const db = await userDb();
  const { data, error } = await db
    .from("binder_shares")
    .select(`created_at, binder:binders(${SUMMARY})`)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Loading shared binders failed: ${error.message}`);
  const binders = data.flatMap(({ binder }) => (binder ? [summarize(binder)] : []));
  const owners = await getProfilesById(binders.map((b) => b.owner_id));
  return binders.map((b) => ({ ...b, owner: owners.get(b.owner_id) ?? null }));
}

export interface BinderSharing {
  people: ProfileSummary[];
  linkToken: string | null;
}

/** Who a binder is shared with and its link token; for its owner. */
export async function getBinderSharing(binderId: string): Promise<BinderSharing> {
  const db = await userDb();
  const [shares, link] = await Promise.all([
    db
      .from("binder_shares")
      .select("created_at, person:profiles(id, username, display_name)")
      .eq("binder_id", binderId)
      .order("created_at"),
    db.from("binder_links").select("token").eq("binder_id", binderId).maybeSingle(),
  ]);
  if (shares.error) throw new Error(`Loading sharing failed: ${shares.error.message}`);
  if (link.error) throw new Error(`Loading sharing failed: ${link.error.message}`);
  return {
    people: shares.data.flatMap(({ person }) => (person ? [person] : [])),
    linkToken: link.data?.token ?? null,
  };
}

/** Whether a binder has been shared with the signed-in user (they can remove it from their list). */
export async function isSharedWithMe(binderId: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  const db = await userDb();
  const { count, error } = await db
    .from("binder_shares")
    .select("binder_id", { count: "exact", head: true })
    .eq("binder_id", binderId)
    .eq("user_id", user.id);
  if (error) throw new Error(`Loading sharing failed: ${error.message}`);
  return (count ?? 0) > 0;
}

const SLOT_CARD_FIELDS =
  "id, display_name, name, rarity, image_url, image_hd_url, image_source, has_normal, has_holo, has_reverse, has_first_edition, cardmarket_id, set:card_sets(name)";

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
      .select(`page, slot, condition, variant, sleeve, card:cards(${SLOT_CARD_FIELDS})`)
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

// ---------------------------------------------------------------------------
// Share links
// ---------------------------------------------------------------------------

export interface LinkedBinder {
  id: string;
  name: string;
  pockets: number;
  page_count: number;
  cover_color: string;
  cover_design: string;
  owner_username: string | null;
  owner_display_name: string | null;
  slots: FilledSlot[];
  targets: TargetSlot[];
  badges: PlacedBadge[];
}

const LINK_TOKEN = /^[A-Za-z0-9_-]{22}$/;

export function isLinkToken(value: unknown): value is string {
  return typeof value === "string" && LINK_TOKEN.test(value);
}

/** The binder behind a share link, or null if the link is wrong or turned off. */
export async function getBinderByLink(token: string): Promise<LinkedBinder | null> {
  if (!isLinkToken(token)) return null;
  const db = await userDb();
  const { data, error } = await db.rpc("get_shared_binder", { p_token: token });
  if (error) throw new Error(`Loading shared binder failed: ${error.message}`);
  const binder = parseLinkedBinder(data);
  if (!binder || binder.badges.length === 0) return binder;
  // Which sets its badges are from, where the visitor may see that.
  const { data: earned, error: badgesError } = await db
    .from("user_badges")
    .select(`id, set:card_sets(${BADGE_SET_FIELDS})`)
    .in("id", binder.badges.map((b) => b.id));
  if (badgesError) throw new Error(`Loading badges failed: ${badgesError.message}`);
  const sets = new Map(earned.map((b) => [b.id, badgeSet(b.set)]));
  return { ...binder, badges: binder.badges.map((b) => ({ ...b, set: sets.get(b.id) ?? null })) };
}

// The RPC returns JSON; check its shape rather than trusting a cast.
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) ? v : null);
const bool = (v: unknown): boolean => v === true;

function parseCard(c: unknown): SlotCard | null {
  if (!isRecord(c)) return null;
  const id = str(c.id);
  const displayName = str(c.display_name);
  const name = str(c.name);
  if (!id || !displayName || !name) return null;
  return {
    id,
    display_name: displayName,
    name,
    rarity: str(c.rarity),
    image_url: str(c.image_url),
    image_hd_url: str(c.image_hd_url),
    image_source: str(c.image_source) ?? "tcgdex",
    set_name: str(c.set_name),
    has_normal: bool(c.has_normal),
    has_holo: bool(c.has_holo),
    has_reverse: bool(c.has_reverse),
    has_first_edition: bool(c.has_first_edition),
    cardmarket_id: typeof c.cardmarket_id === "number" && Number.isInteger(c.cardmarket_id) ? c.cardmarket_id : null,
  };
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const fraction = (v: unknown): number | null => (typeof v === "number" && v >= 0 && v <= 1 ? v : null);

function parseLinkedBinder(data: unknown): LinkedBinder | null {
  if (!isRecord(data)) return null;
  const id = str(data.id);
  const name = str(data.name);
  const pockets = num(data.pockets);
  const pageCount = num(data.page_count);
  const cover = str(data.cover_color);
  if (!id || !name || !pockets || !pageCount || !cover || !Array.isArray(data.slots)) return null;

  const slots: FilledSlot[] = [];
  for (const raw of data.slots) {
    if (!isRecord(raw)) continue;
    const page = num(raw.page);
    const slot = num(raw.slot);
    const condition = str(raw.condition);
    const variant = str(raw.variant);
    const card = parseCard(raw.card);
    if (page === null || slot === null || !condition || !variant || !card) continue;
    slots.push({ page, slot, condition, variant, sleeve: str(raw.sleeve) ?? "clear", card });
  }

  const targets: TargetSlot[] = [];
  for (const raw of list(data.targets)) {
    if (!isRecord(raw)) continue;
    const page = num(raw.page);
    const slot = num(raw.slot);
    const variant = str(raw.variant);
    const card = parseCard(raw.card);
    if (page === null || slot === null || !variant || !card) continue;
    targets.push({ page, slot, variant, card });
  }

  const badges: PlacedBadge[] = [];
  for (const raw of list(data.badges)) {
    if (!isRecord(raw)) continue;
    const badgeId = str(raw.id);
    const badge = str(raw.badge);
    const x = fraction(raw.x);
    const y = fraction(raw.y);
    if (!badgeId || !badge || x === null || y === null) continue;
    badges.push({ id: badgeId, badge, set: null, x, y });
  }

  return {
    id,
    name,
    pockets,
    page_count: pageCount,
    cover_color: cover,
    cover_design: str(data.cover_design) ?? "none",
    owner_username: str(data.owner_username),
    owner_display_name: str(data.owner_display_name),
    slots,
    targets,
    badges,
  };
}

// ---------------------------------------------------------------------------
// Master Sets
// ---------------------------------------------------------------------------

export interface GoalBinder {
  id: string;
  have: number;
  need: number;
}

/** The signed-in user's Master Set binder for a set, with progress; null if none or signed out. */
export async function getMyGoalBinder(setId: string): Promise<GoalBinder | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await userDb();
  const { data, error } = await db
    .from("binders")
    .select("id, binder_slots(count), binder_targets(count)")
    .eq("owner_id", user.id)
    .eq("goal_set_id", setId)
    .maybeSingle();
  if (error) throw new Error(`Loading Master Set failed: ${error.message}`);
  if (!data) return null;
  return { id: data.id, have: data.binder_slots[0]?.count ?? 0, need: data.binder_targets[0]?.count ?? 0 };
}

export interface TargetSlot {
  page: number;
  slot: number;
  variant: string;
  card: SlotCard;
}

/** The cards a Master Set binder's pockets are for (empty for ordinary binders). At most 200 pages × 9. */
export async function getTargets(binderId: string): Promise<TargetSlot[]> {
  const db = await userDb();
  const targets: TargetSlot[] = [];
  for (let from = 0; ; from += ROWS_PER_REQUEST) {
    const { data, error } = await db
      .from("binder_targets")
      .select(`page, slot, variant, card:cards(${SLOT_CARD_FIELDS})`)
      .eq("binder_id", binderId)
      .order("page")
      .order("slot")
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (error) throw new Error(`Loading the set's cards failed: ${error.message}`);
    for (const { card, ...target } of data) {
      if (!card) continue;
      const { set, ...rest } = card;
      targets.push({ ...target, card: { ...rest, set_name: set?.name ?? null } });
    }
    if (data.length < ROWS_PER_REQUEST) return targets;
  }
}

export interface PlacedBadge {
  /** The earned badge's id. */
  id: string;
  badge: string;
  /** The set it was earned with. */
  set: BadgeSet | null;
  x: number;
  y: number;
}
