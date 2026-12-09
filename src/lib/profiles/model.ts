// Profile vocabulary and input validation, shared by pages, client components
// and server actions. The database enforces the same rules (profiles migration).

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const DISPLAY_NAME_MAX = 40;

const USERNAME = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set([
  "admin", "administrator", "moderator", "support", "help", "root", "system",
  "staff", "official", "tcgbinder", "me", "settings", "profile", "api",
]);

export interface PublicProfile {
  id: string;
  username: string;
  display_name: string | null;
}

/** "@Kris_01 " → "kris_01"; null if it isn't a valid username. */
export function parseUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/^@/, "").toLowerCase();
  return USERNAME.test(name) && !RESERVED.has(name) ? name : null;
}

/** Why a username can't be used, for form messages; null when it's fine. */
export function usernameProblem(value: string): string | null {
  const name = value.trim().replace(/^@/, "").toLowerCase();
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) {
    return `Use ${USERNAME_MIN}–${USERNAME_MAX} characters.`;
  }
  if (!USERNAME.test(name)) return "Use only letters, numbers and underscores.";
  if (RESERVED.has(name)) return "That username is reserved. Try another.";
  return null;
}

/** Empty means "no display name" (null); otherwise 1–40 characters. undefined = invalid. */
export function parseDisplayName(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const name = value.replace(/\s+/g, " ").trim();
  if (!name) return null;
  return name.length <= DISPLAY_NAME_MAX ? name : undefined;
}

export function profileHref(username: string): string {
  return `/u/${username}`;
}
