"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";

/** Marks notifications up to `until` (the newest one shown) as seen; later ones stay new. */
export async function markNotificationsRead(until: string): Promise<void> {
  await requireUser("/notifications");
  if (typeof until !== "string" || until.length > 40 || Number.isNaN(Date.parse(until))) return;
  const db = await userDb();
  const { error } = await db.rpc("mark_notifications_read", { p_until: until });
  if (error) {
    console.error("[notifications] marking read failed:", error.message);
    return;
  }
  refresh();
}
