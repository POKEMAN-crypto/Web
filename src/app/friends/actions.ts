"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { parseUserId } from "@/lib/friends/model";
import { userDb } from "@/lib/supabase/server";

// The database functions check every rule (who may answer, limits); ids are
// validated here first.

export type FriendResult = { ok: true } | { ok: false; error: string };

function failure(error: { code?: string; message: string }): FriendResult {
  // What's on screen may be out of date, so show it as it is now.
  refresh();
  // Our database functions raise messages written for users.
  if ((error.code === "23514" || error.code === "42501") && !/violates|permission denied/i.test(error.message)) {
    return { ok: false, error: error.message };
  }
  console.error("[friends]", error.code, error.message);
  return { ok: false, error: "That didn't work. Please try again." };
}

/** Sends a friend request; if they already sent one, you become friends. */
export async function addFriend(userId: string): Promise<FriendResult> {
  await requireUser("/friends");
  const id = parseUserId(userId);
  if (!id) return { ok: false, error: "That collector can't be found." };
  const db = await userDb();
  const { error } = await db.rpc("send_friend_request", { p_user: id });
  if (error) return failure(error);
  refresh();
  return { ok: true };
}

export async function answerFriendRequest(userId: string, accept: boolean): Promise<FriendResult> {
  await requireUser("/friends");
  const id = parseUserId(userId);
  if (!id) return { ok: false, error: "That collector can't be found." };
  const db = await userDb();
  const { error } = await db.rpc("respond_to_friend_request", { p_user: id, p_accept: accept === true });
  if (error) return failure(error);
  refresh();
  return { ok: true };
}

/** Ends a friendship, or takes back a request. */
export async function removeFriend(userId: string): Promise<FriendResult> {
  await requireUser("/friends");
  const id = parseUserId(userId);
  if (!id) return { ok: false, error: "That collector can't be found." };
  const db = await userDb();
  const { error } = await db.rpc("remove_friend", { p_user: id });
  if (error) return failure(error);
  refresh();
  return { ok: true };
}
