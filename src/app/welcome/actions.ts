"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { uploadProfileImage } from "@/app/profile/actions";
import { requireUser, safeReturnPath } from "@/lib/auth";
import { parseDisplayName, parseUsername, usernameProblem } from "@/lib/profiles/model";
import { getMyProfile } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";

export interface WelcomeState {
  field: "username" | "nickname" | "picture" | null;
  error: string | null;
}

const fail = (field: WelcomeState["field"], error: string): WelcomeState => ({ field, error });

/** A new user's username, nickname and (if they like) picture. */
export async function createProfile(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const user = await requireUser("/welcome");
  const typed = String(formData.get("username") ?? "");
  const username = parseUsername(typed);
  if (!username) return fail("username", usernameProblem(typed) ?? "Choose another username.");
  const nickname = parseDisplayName(formData.get("nickname"));
  if (nickname === undefined) return fail("nickname", "Keep your nickname to 40 characters.");
  if (nickname === null) return fail("nickname", "Choose a nickname.");

  const db = await userDb();
  const values = { username, display_name: nickname };
  // There's one already if only the picture failed the first time.
  const { error } = (await getMyProfile()) ? await db.from("profiles").update(values).eq("id", user.id) : await db.from("profiles").insert(values);
  if (error) {
    if (error.code === "23505") return fail("username", `@${username} is taken. Try another.`);
    console.error("[welcome]", error.code, error.message);
    return fail(null, "Couldn't save your profile. Please try again.");
  }

  const picture = formData.get("file");
  if (picture instanceof File && picture.size > 0) {
    const form = new FormData();
    form.set("kind", "avatar");
    form.set("file", picture);
    const result = await uploadProfileImage(form);
    if (!result.ok) return fail("picture", `${result.error} You can also go on without one.`);
  }
  refresh();
  redirect(safeReturnPath(formData.get("next")));
}
