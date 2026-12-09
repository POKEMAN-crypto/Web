import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userDb } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email: string | null;
}

/**
 * The signed-in user, or null. getClaims() verifies the session token rather
 * than trusting the cookie. Deduplicated per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // getClaims() reads the clock to check token expiry; io() keeps that read
  // out of prerendering, so it always happens per request.
  await io();
  const db = await userDb();
  const { data, error } = await db.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
});

/** The signed-in user; otherwise redirects to sign-in and back to `returnTo`. */
export async function requireUser(returnTo: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeReturnPath(returnTo))}`);
  return user;
}

/**
 * Only same-site paths are allowed as a post-sign-in destination, so a crafted
 * link can't bounce users to another site ("//evil.com", "https://…").
 */
export function safeReturnPath(value: unknown, fallback = "/binders"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}
