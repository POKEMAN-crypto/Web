import "server-only";
import { requireUser } from "@/lib/auth";
import { setAssetUrl } from "@/lib/catalogue/constants";
import { userDb } from "@/lib/supabase/server";
import type { BadgeSet, EarnedBadge } from "./model";

/** What a badge needs of its set, for selects. */
export const BADGE_SET_FIELDS = "id, name, code, symbol_url";

export function badgeSet(set: { id: string; name: string; code: string | null; symbol_url: string | null } | null): BadgeSet | null {
  if (!set) return null;
  const initials = set.name
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => w.slice(0, 1))
    .join("");
  return { id: set.id, name: set.name, symbolUrl: setAssetUrl(set.symbol_url), label: (set.code || initials).slice(0, 4).toUpperCase() };
}

/** Someone's badges that the reader may see, first earned first. */
export async function listBadgesOf(userId: string): Promise<EarnedBadge[]> {
  const db = await userDb();
  const { data, error } = await db
    .from("user_badges")
    .select(`id, badge_code, earned_at, badge:badges(name), set:card_sets(${BADGE_SET_FIELDS})`)
    .eq("user_id", userId)
    .order("earned_at")
    .order("id")
    .limit(500);
  if (error) throw new Error(`Loading badges failed: ${error.message}`);
  return data.map((b) => ({ id: b.id, code: b.badge_code, name: b.badge?.name ?? "Badge", set: badgeSet(b.set), earnedAt: b.earned_at }));
}

/** The signed-in user's badges. */
export async function listMyBadges(): Promise<EarnedBadge[]> {
  const user = await requireUser("/badges");
  return listBadgesOf(user.id);
}
