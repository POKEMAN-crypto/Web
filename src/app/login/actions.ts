"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safeReturnPath } from "@/lib/auth";
import { parseEmail, passwordProblem } from "@/lib/auth-rules";
import { siteUrl } from "@/lib/supabase/env";
import { userDb } from "@/lib/supabase/server";
import { SESSION_ONLY_COOKIE } from "@/lib/supabase/session-cookies";

export interface AuthState {
  error: string | null;
  email: string;
  stay: boolean;
  /** An email is on its way: a sign-in link, a password reset, or a new account's confirmation. */
  sent: "link" | "reset" | "confirm" | null;
}

const TOO_MANY = "Too many tries in a short time. Please wait a while and try again.";
const isRateLimited = (error: { status?: number; message: string }) => error.status === 429 || /rate limit/i.test(error.message);

const backTo = (path: string) => `${siteUrl()}/auth/callback?next=${encodeURIComponent(path)}`;

/** Remembers whether the session should outlive the browser. Before signing in, which writes the session's cookies. */
async function rememberStay(stay: boolean) {
  const jar = await cookies();
  if (stay) jar.delete(SESSION_ONLY_COOKIE);
  else jar.set(SESSION_ONLY_COOKIE, "1", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
}

/** The sign-in form: by password, or (its other buttons) by email link, or a new password. */
export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const intent = String(formData.get("intent") ?? "password");
  const typed = String(formData.get("email") ?? "").slice(0, 254);
  const password = String(formData.get("password") ?? "");
  const stay = formData.get("stay") === "on";
  const next = safeReturnPath(formData.get("next"));
  const state = (more: Partial<AuthState>): AuthState => ({ error: null, email: typed, stay, sent: null, ...more });

  const email = parseEmail(typed);
  if (!email) return state({ error: "Enter a valid email address." });
  const db = await userDb();

  if (intent === "link" || intent === "reset") {
    await rememberStay(stay);
    const { error } =
      intent === "link"
        ? // Only for accounts there are: new ones are made on the register page.
          await db.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: backTo(next) } })
        : await db.auth.resetPasswordForEmail(email, { redirectTo: backTo("/profile/password") });
    if (error && isRateLimited(error)) return state({ error: TOO_MANY });
    // Other errors mostly mean there's no such account, which isn't said.
    if (error) console.error("[auth] email not sent:", error.code);
    return state({ sent: intent, email });
  }

  if (!password) return state({ error: "Enter your password." });
  await rememberStay(stay);
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) {
    if (isRateLimited(error)) return state({ error: TOO_MANY });
    if (error.code === "email_not_confirmed") {
      return state({ error: "Confirm your email first: open the link we sent you when you registered. Can't find it? Register again to get a new one." });
    }
    if (error.code === "invalid_credentials") return state({ error: "That email and password don't match." });
    console.error("[auth] sign-in failed:", error.code);
    return state({ error: "Couldn't sign you in. Please try again." });
  }
  const { data: profile } = await db.from("profiles").select("id").eq("id", data.user.id).maybeSingle();
  redirect(profile ? next : `/welcome?next=${encodeURIComponent(next)}`);
}

/** Creates an account with an email and password. */
export async function register(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const typed = String(formData.get("email") ?? "").slice(0, 254);
  const password = String(formData.get("password") ?? "");
  const stay = formData.get("stay") === "on";
  const next = safeReturnPath(formData.get("next"));
  const state = (more: Partial<AuthState>): AuthState => ({ error: null, email: typed, stay, sent: null, ...more });

  const email = parseEmail(typed);
  if (!email) return state({ error: "Enter a valid email address." });
  const problem = passwordProblem(password);
  if (problem) return state({ error: problem });

  await rememberStay(stay);
  const welcome = `/welcome?next=${encodeURIComponent(next)}`;
  const db = await userDb();
  const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: backTo(welcome) } });
  if (error) {
    if (isRateLimited(error)) return state({ error: TOO_MANY });
    if (error.code === "weak_password") return state({ error: "That password is too easy to guess. Choose another." });
    if (error.code === "user_already_exists" || error.code === "email_exists") return state({ error: "That email already has an account. Sign in instead." });
    console.error("[auth] registering failed:", error.code);
    return state({ error: "Couldn't create your account. Please try again." });
  }
  // No session yet: the email has to be confirmed first.
  if (!data.session) return state({ sent: "confirm", email });
  redirect(welcome);
}
