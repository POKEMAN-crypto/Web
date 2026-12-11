import "server-only";
import { requireUser } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";

export interface EarnedBadge {
  id: string;
  code: string;
  name: string;
  /** The set it was earned with, for Master Set Stars. */
  setName: string | null;
  earnedAt: string;
}

/** The signed-in user's badges, first earned first. */
export async function listMyBadges(): Promise<EarnedBadge[]> {
  const user = await requireUser("/badges");
  const db = await userDb();
  // Badges on binders others share are readable too, so ask for one's own.
  const { data, error } = await db
    .from("user_badges")
    .select("id, badge_code, earned_at, badge:badges(name), set:card_sets(name)")
    .eq("user_id", user.id)
    .order("earned_at")
    .order("id")
    .limit(500);
  if (error) throw new Error(`Loading badges failed: ${error.message}`);
  return data.map((b) => ({ id: b.id, code: b.badge_code, name: b.badge?.name ?? "Badge", setName: b.set?.name ?? null, earnedAt: b.earned_at }));
}

/** How many badges the signed-in user has. */
export async function countMyBadges(): Promise<number> {
  const user = await requireUser("/collection");
  const db = await userDb();
  const { count, error } = await db.from("user_badges").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if (error) throw new Error(`Counting badges failed: ${error.message}`);
  return count ?? 0;
}
