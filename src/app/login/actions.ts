"use server";

import { safeReturnPath } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";

export type SignInState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

// Deliberately simple: the real check is Supabase delivering the email.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendSignInLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeReturnPath(formData.get("next"));

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address.", email };
  }

  const db = await userDb();
  const { error } = await db.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    // Supabase's built-in mailer allows only a few emails per hour.
    const rateLimited = error.status === 429 || /rate limit/i.test(error.message);
    return {
      status: "error",
      email,
      message: rateLimited
        ? "Too many sign-in emails were requested. Please wait a few minutes and try again."
        : "We couldn't send the sign-in email. Please try again.",
    };
  }

  return { status: "sent", email };
}
