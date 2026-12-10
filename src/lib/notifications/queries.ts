import "server-only";
import { PROFILE_FIELDS } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";
import { parseNotificationKind, type Notification } from "./model";

const LIST_LIMIT = 60;

/** The signed-in user's latest notifications, newest first. */
export async function listNotifications(userId: string): Promise<Notification[]> {
  const db = await userDb();
  const { data, error } = await db
    .from("notifications")
    .select(`id, kind, created_at, read_at, actor:profiles!notifications_actor_id_fkey(${PROFILE_FIELDS}), binder:binders(id, name)`)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw new Error(`Loading notifications failed: ${error.message}`);
  return data.flatMap((n) => {
    const kind = parseNotificationKind(n.kind);
    if (!kind) return [];
    return [{ id: n.id, kind, actor: n.actor, binder: n.binder, createdAt: n.created_at, unread: n.read_at === null }];
  });
}

/** How many notifications the signed-in user hasn't seen (for the header). */
export async function countUnreadNotifications(userId: string): Promise<number> {
  const db = await userDb();
  const { count, error } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) {
    console.error("[notifications] counting unread failed:", error.message);
    return 0;
  }
  return count ?? 0;
}
