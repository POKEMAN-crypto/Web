import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";

let client: SupabaseClient<Database> | undefined;

/**
 * Anonymous client for public data (the card catalogue). It uses the
 * publishable key and no session, so row-level security applies exactly as
 * for a signed-out visitor, and it is safe to use inside "use cache".
 */
export function publicDb(): SupabaseClient<Database> {
  client ??= createClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
