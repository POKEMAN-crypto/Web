import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";
import { parseUsername, type PublicProfile } from "./model";

// Profiles are public (username, display name, bio, country, pictures), so these work for
// signed-out visitors too. Only these columns are readable by the API roles.
export const PROFILE_FIELDS = "id, username, display_name, bio, country, avatar_path, banner_path, created_at";

/** The signed-in user's profile; null if signed out or no username picked yet. */
export async function getMyProfile(): Promise<PublicProfile | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await userDb();
  const { data, error } = await db.from("profiles").select(PROFILE_FIELDS).eq("id", user.id).maybeSingle();
  if (error) throw new Error(`Loading your profile failed: ${error.message}`);
  return data;
}

export async function getProfileByUsername(username: string): Promise<PublicProfile | null> {
  const name = parseUsername(username);
  if (!name) return null;
  const db = await userDb();
  const { data, error } = await db.from("profiles").select(PROFILE_FIELDS).eq("username", name).maybeSingle();
  if (error) throw new Error(`Loading profile failed: ${error.message}`);
  return data;
}

/** Profiles by id, for showing owners' names next to binders. */
export async function getProfilesById(ids: string[]): Promise<Map<string, PublicProfile>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const db = await userDb();
  const { data, error } = await db.from("profiles").select(PROFILE_FIELDS).in("id", unique);
  if (error) throw new Error(`Loading profiles failed: ${error.message}`);
  return new Map(data.map((p) => [p.id, p]));
}

const SEARCH_LIMIT = 24;

/** Escapes LIKE wildcards so user input matches literally. */
function likeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** People whose username starts with, or display name contains, the query. */
export async function searchProfiles(query: string): Promise<PublicProfile[]> {
  const q = query.trim().replace(/^@/, "").replace(/\s+/g, " ").slice(0, 40);
  if (!q) return [];
  const db = await userDb();
  const pattern = likeLiteral(q.toLowerCase());
  const [byUsername, byName] = await Promise.all([
    db.from("profiles").select(PROFILE_FIELDS).like("username", `${pattern}%`).order("username").limit(SEARCH_LIMIT),
    db.from("profiles").select(PROFILE_FIELDS).ilike("display_name", `%${likeLiteral(q)}%`).order("username").limit(SEARCH_LIMIT),
  ]);
  if (byUsername.error) throw new Error(`People search failed: ${byUsername.error.message}`);
  if (byName.error) throw new Error(`People search failed: ${byName.error.message}`);
  const seen = new Map<string, PublicProfile>();
  for (const p of [...byUsername.data, ...byName.data]) seen.set(p.id, p);
  return [...seen.values()].slice(0, SEARCH_LIMIT);
}
