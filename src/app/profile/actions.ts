"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { requireUser, safeReturnPath } from "@/lib/auth";
import { parseCountry } from "@/lib/profiles/countries";
import {
  BIO_MAX,
  PROFILE_IMAGE_MAX_BYTES,
  PROFILE_IMAGE_SIZES,
  PROFILE_IMAGES_BUCKET,
  parseBio,
  parseDisplayName,
  parseUsername,
  profileHref,
  usernameProblem,
  type ProfileImageKind,
} from "@/lib/profiles/model";
import { getMyProfile } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";

export interface ProfileFormState {
  error: string | null;
  values?: { username: string; displayName: string; bio: string; country: string };
}

/** Creates or updates the signed-in user's profile, then goes to it (or back to `next`). */
export async function saveProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  await requireUser("/profile");
  const values = {
    username: String(formData.get("username") ?? ""),
    displayName: String(formData.get("display_name") ?? ""),
    bio: String(formData.get("bio") ?? ""),
    country: String(formData.get("country") ?? ""),
  };

  const username = parseUsername(values.username);
  if (!username) return { error: usernameProblem(values.username) ?? "Choose another username.", values };
  const displayName = parseDisplayName(values.displayName);
  if (displayName === undefined) return { error: "Keep the display name to 40 characters.", values };
  const bio = parseBio(values.bio);
  if (bio === undefined) return { error: `Keep your bio to ${BIO_MAX} characters.`, values };
  const country = parseCountry(values.country);
  if (country === undefined) return { error: "Pick a country from the list.", values };

  const db = await userDb();
  const existing = await getMyProfile();
  const { error } = existing
    ? await db.from("profiles").update({ username, display_name: displayName, bio, country }).eq("id", existing.id)
    : // A new profile's form has no bio or country; they are added later.
      await db.from("profiles").insert({ username, display_name: displayName });
  if (error) {
    if (error.code === "23505") return { error: `@${username} is taken. Try another.`, values };
    console.error("[profiles]", error.code, error.message);
    return { error: "Couldn't save your profile. Please try again.", values };
  }
  refresh();
  const next = formData.get("next");
  redirect(typeof next === "string" && next ? safeReturnPath(next, profileHref(username)) : profileHref(username));
}

export type ImageResult = { ok: true } | { ok: false; error: string };

const ACCEPTED_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

function parseKind(value: unknown): ProfileImageKind | null {
  return value === "avatar" || value === "banner" ? value : null;
}

/**
 * Stores a new profile picture or banner. The browser sends it already
 * shrunk; here it is decoded and re-encoded as WebP at the exact size, which
 * also drops anything but the pixels (location data, scripts in odd formats).
 */
export async function uploadProfileImage(formData: FormData): Promise<ImageResult> {
  const user = await requireUser("/profile");
  const kind = parseKind(formData.get("kind"));
  const file = formData.get("file");
  if (!kind || !(file instanceof File)) return { ok: false, error: "That upload didn't work. Try again." };
  if (!ACCEPTED_TYPES.has(file.type)) return { ok: false, error: "Use a JPEG, PNG or WebP picture." };
  if (file.size === 0 || file.size > PROFILE_IMAGE_MAX_BYTES) return { ok: false, error: "That picture is too large. Try a smaller one." };

  const profile = await getMyProfile();
  if (!profile) return { ok: false, error: "Pick a username first." };

  const { width, height } = PROFILE_IMAGE_SIZES[kind];
  let webp: Buffer;
  try {
    webp = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000, animated: false })
      .rotate()
      .resize(width, height, { fit: "cover", position: "attention" })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return { ok: false, error: "That file isn't a picture we can read." };
  }

  const path = `${user.id}/${kind}-${randomBytes(12).toString("hex")}.webp`;
  const db = await userDb();
  const upload = await db.storage.from(PROFILE_IMAGES_BUCKET).upload(path, webp, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  if (upload.error) {
    console.error("[profiles] upload failed:", upload.error.message);
    return { ok: false, error: "Couldn't save the picture. Please try again." };
  }

  const column = kind === "avatar" ? "avatar_path" : "banner_path";
  const { error } = await db
    .from("profiles")
    .update(kind === "avatar" ? { avatar_path: path } : { banner_path: path })
    .eq("id", user.id);
  if (error) {
    console.error("[profiles] saving picture failed:", error.code, error.message);
    await db.storage.from(PROFILE_IMAGES_BUCKET).remove([path]);
    return { ok: false, error: "Couldn't save the picture. Please try again." };
  }
  await removeOldFile(profile[column], path);
  refresh();
  return { ok: true };
}

/** Takes the picture or banner off the profile and deletes the file. */
export async function removeProfileImage(kindValue: string): Promise<ImageResult> {
  const user = await requireUser("/profile");
  const kind = parseKind(kindValue);
  if (!kind) return { ok: false, error: "Something went wrong. Try again." };
  const profile = await getMyProfile();
  if (!profile) return { ok: false, error: "Pick a username first." };

  const column = kind === "avatar" ? "avatar_path" : "banner_path";
  const db = await userDb();
  const { error } = await db
    .from("profiles")
    .update(kind === "avatar" ? { avatar_path: null } : { banner_path: null })
    .eq("id", user.id);
  if (error) {
    console.error("[profiles] removing picture failed:", error.code, error.message);
    return { ok: false, error: "Couldn't remove the picture. Please try again." };
  }
  await removeOldFile(profile[column], null);
  refresh();
  return { ok: true };
}

/** Deletes a replaced picture; a leftover file is harmless, so failures are only logged. */
async function removeOldFile(oldPath: string | null, newPath: string | null) {
  if (!oldPath || oldPath === newPath) return;
  const db = await userDb();
  const { error } = await db.storage.from(PROFILE_IMAGES_BUCKET).remove([oldPath]);
  if (error) console.error("[profiles] deleting old picture failed:", error.message);
}
