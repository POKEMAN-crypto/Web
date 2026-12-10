import "server-only";
import type { PublicProfile } from "@/lib/profiles/model";
import { PROFILE_FIELDS } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";
import { friendState, type FriendState } from "./model";

// Reads run as the signed-in user: row-level security limits friendships to
// the ones they are part of.

export interface FriendLists {
  friends: PublicProfile[];
  /** Requests waiting for the signed-in user's answer. */
  incoming: PublicProfile[];
  /** Requests they sent. */
  outgoing: PublicProfile[];
}

const LIST_LIMIT = 500;

/** The signed-in user's friends (by username) and open requests (newest first). */
export async function listFriends(userId: string): Promise<FriendLists> {
  const db = await userDb();
  const { data, error } = await db
    .from("friendships")
    .select(
      `user_a, status, requested_by, a:profiles!friendships_user_a_fkey(${PROFILE_FIELDS}), b:profiles!friendships_user_b_fkey(${PROFILE_FIELDS})`,
    )
    .or(`user_a.eq.${userId},user_b.eq.${userId}`)
    .neq("status", "declined")
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw new Error(`Loading friends failed: ${error.message}`);

  const lists: FriendLists = { friends: [], incoming: [], outgoing: [] };
  for (const row of data) {
    const person = row.user_a === userId ? row.b : row.a;
    const state = friendState(userId, row);
    if (state !== "none") lists[state].push(person);
  }
  lists.friends.sort((x, y) => x.username.localeCompare(y.username, "en"));
  return lists;
}

/** How the signed-in user stands with each of these people; anyone missing is "none". */
export async function getFriendStates(userId: string, ids: string[]): Promise<Map<string, FriendState>> {
  const unique = [...new Set(ids)].filter((id) => id !== userId);
  if (unique.length === 0) return new Map();
  const list = unique.join(",");
  const db = await userDb();
  const { data, error } = await db
    .from("friendships")
    .select("user_a, user_b, status, requested_by")
    .or(`and(user_a.eq.${userId},user_b.in.(${list})),and(user_b.eq.${userId},user_a.in.(${list}))`);
  if (error) throw new Error(`Loading friends failed: ${error.message}`);
  return new Map(data.map((row) => [row.user_a === userId ? row.user_b : row.user_a, friendState(userId, row)]));
}

/** How many friend requests wait for the signed-in user's answer (for the header). */
export async function countFriendRequests(userId: string): Promise<number> {
  const db = await userDb();
  const { count, error } = await db
    .from("friendships")
    .select("user_a", { count: "exact", head: true })
    .or(`user_a.eq.${userId},user_b.eq.${userId}`)
    .eq("status", "pending")
    .neq("requested_by", userId);
  if (error) {
    console.error("[friends] counting requests failed:", error.message);
    return 0;
  }
  return count ?? 0;
}
