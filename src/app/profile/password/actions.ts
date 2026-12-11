"use server";

import { requireUser } from "@/lib/auth";
import { passwordProblem } from "@/lib/auth-rules";
import { userDb } from "@/lib/supabase/server";

export interface PasswordState {
  error: string | null;
  done: boolean;
}

/** Sets the signed-in user's password, and signs out everywhere else. */
export async function setPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  await requireUser("/profile/password");
  const password = String(formData.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { error: problem, done: false };

  const db = await userDb();
  const { error } = await db.auth.updateUser({ password });
  if (error) {
    const message =
      error.code === "same_password"
        ? "That's your password already. Choose a different one."
        : error.code === "weak_password"
          ? "That password is too easy to guess. Choose another."
          : error.code === "reauthentication_needed"
            ? "To keep your account safe, sign out, use “Forgot your password?” on the sign-in page, and open the link it sends you."
            : "Couldn't save your password. Please try again.";
    console.error("[auth] setting password failed:", error.code);
    return { error: message, done: false };
  }
  const { error: others } = await db.auth.signOut({ scope: "others" });
  if (others) console.error("[auth] signing out elsewhere failed:", others.code);
  return { error: null, done: true };
}
