// Profile vocabulary and input validation, shared by pages, client components
// and server actions. The database enforces the same rules (profiles migration).

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 300;

/** Profile pictures: the bucket, and the size each picture is stored at. */
export const PROFILE_IMAGES_BUCKET = "profile-images";
export const PROFILE_IMAGE_SIZES = {
  avatar: { width: 512, height: 512 },
  banner: { width: 1500, height: 500 },
} as const;
export type ProfileImageKind = keyof typeof PROFILE_IMAGE_SIZES;
/** Largest upload the server accepts (the browser shrinks pictures before sending). */
export const PROFILE_IMAGE_MAX_BYTES = 900 * 1024;

const USERNAME = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set([
  "admin", "administrator", "moderator", "support", "help", "root", "system",
  "staff", "official", "tcgbinder", "me", "settings", "profile", "api",
]);

export interface PublicProfile {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  /** ISO 3166-1 alpha-2 code, e.g. "BG". */
  country: string | null;
  avatar_path: string | null;
  banner_path: string | null;
  created_at: string;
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

/**
 * Empty means "no bio" (null); otherwise up to 300 characters. Line breaks are
 * kept, at most one blank line in a row. undefined = invalid.
 */
export function parseBio(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const bio = value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!bio) return null;
  return [...bio].length <= BIO_MAX ? bio : undefined;
}

/** Public address of a stored profile picture, or null. */
export function profileImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  const file = path.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${PROFILE_IMAGES_BUCKET}/${file}`;
}

/** What to call someone: their display name, else @username. */
export function profileName(p: Pick<PublicProfile, "username" | "display_name">): string {
  return p.display_name ?? `@${p.username}`;
}

/** The part of a profile shown in short lists (sharing, owners). */
export type ProfileSummary = Pick<PublicProfile, "id" | "username" | "display_name">;
