import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";
import { SESSION_ONLY_COOKIE, sessionCookieOptions } from "./session-cookies";

/**
 * Supabase client acting as the signed-in user (session from cookies), so
 * row-level security limits it to that user's data. Create one per request;
 * never use it inside "use cache".
 */
export async function userDb() {
  // The client reads the clock before each query (to check the session's
  // expiry); io() keeps that per request, never in a prerender.
  await io();
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          const sessionOnly = cookieStore.has(SESSION_ONLY_COOKIE);
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, sessionCookieOptions(options, sessionOnly));
        } catch {
          // Server Components can't set cookies. proxy.ts refreshes the session
          // on every request, so a write skipped here is safe to drop.
        }
      },
    },
  });
}
