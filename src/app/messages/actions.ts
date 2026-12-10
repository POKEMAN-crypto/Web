"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { MESSAGE_MAX, parseMessageBody } from "@/lib/messages/model";
import { getProfileByUsername } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";

export type SendResult = { ok: true } | { ok: false; error: string };

/** Sends a text message to someone, by username. */
export async function sendMessage(username: string, rawBody: string): Promise<SendResult> {
  const user = await requireUser("/messages");
  const body = parseMessageBody(rawBody);
  if (!body) return { ok: false, error: `Write a message of up to ${MESSAGE_MAX} characters.` };
  const recipient = await getProfileByUsername(username);
  if (!recipient || recipient.id === user.id) return { ok: false, error: "That collector can't be found." };

  const db = await userDb();
  const { error } = await db.rpc("send_message", { p_recipient: recipient.id, p_body: body });
  if (error) {
    if (error.code === "P0001") return { ok: false, error: "You're sending messages quickly. Wait a moment, then try again." };
    if (error.code === "42501") return { ok: false, error: "Pick a username before sending messages." };
    console.error("[messages] sending failed:", error.code, error.message);
    return { ok: false, error: "Couldn't send your message. Please try again." };
  }
  refresh();
  return { ok: true };
}
