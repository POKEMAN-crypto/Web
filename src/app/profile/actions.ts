"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, safeReturnPath } from "@/lib/auth";
import { parseDisplayName, parseUsername, profileHref, usernameProblem } from "@/lib/profiles/model";
import { getMyProfile } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";

export interface ProfileFormState {
  error: string | null;
  values?: { username: string; displayName: string };
}

/** Creates or updates the signed-in user's profile, then goes to it (or back to `next`). */
export async function saveProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  await requireUser("/profile");
  const rawUsername = String(formData.get("username") ?? "");
  const rawDisplayName = String(formData.get("display_name") ?? "");
  const values = { username: rawUsername, displayName: rawDisplayName };

  const username = parseUsername(rawUsername);
  if (!username) return { error: usernameProblem(rawUsername) ?? "Choose another username.", values };
  const displayName = parseDisplayName(rawDisplayName);
  if (displayName === undefined) return { error: "Keep the display name to 40 characters.", values };

  const db = await userDb();
  const existing = await getMyProfile();
  const { error } = existing
    ? await db.from("profiles").update({ username, display_name: displayName }).eq("id", existing.id)
    : await db.from("profiles").insert({ username, display_name: displayName });
  if (error) {
    if (error.code === "23505") return { error: `@${username} is taken. Try another.`, values };
    console.error("[profiles]", error.code, error.message);
    return { error: "Couldn't save your profile. Please try again.", values };
  }

  refresh();
  const next = formData.get("next");
  redirect(typeof next === "string" && next ? safeReturnPath(next, profileHref(username)) : profileHref(username));
}
