import "server-only";
import { requireUser } from "@/lib/auth";
import type { PublicProfile } from "@/lib/profiles/model";
import { getProfilesById } from "@/lib/profiles/queries";
import { userDb } from "@/lib/supabase/server";
import { parseKind, type Message, type MessageKind } from "./model";

// Reads run as the signed-in user: row-level security limits conversations and
// messages to the ones they take part in.

export interface ConversationSummary {
  id: string;
  partner: PublicProfile | null;
  lastMessageAt: string;
  lastKind: MessageKind | null;
  lastBody: string | null;
  lastFromMe: boolean;
  unread: boolean;
}

const INBOX_LIMIT = 100;

/** The signed-in user's conversations, latest first. */
export async function listConversations(): Promise<ConversationSummary[]> {
  const user = await requireUser("/messages");
  const db = await userDb();
  const { data, error } = await db
    .from("conversations")
    .select("id, user_a, user_b, last_message_at, last_sender_id, last_kind, last_body, user_a_read_at, user_b_read_at")
    .or(`user_a.eq.${user.id},user_b.eq.${user.id}`)
    .order("last_message_at", { ascending: false })
    .limit(INBOX_LIMIT);
  if (error) throw new Error(`Loading messages failed: ${error.message}`);

  const partners = await getProfilesById(data.map((c) => (c.user_a === user.id ? c.user_b : c.user_a)));
  return data.map((c) => {
    const iAmA = c.user_a === user.id;
    const readAt = iAmA ? c.user_a_read_at : c.user_b_read_at;
    return {
      id: c.id,
      partner: partners.get(iAmA ? c.user_b : c.user_a) ?? null,
      lastMessageAt: c.last_message_at,
      lastKind: parseKind(c.last_kind),
      lastBody: c.last_body,
      lastFromMe: c.last_sender_id === user.id,
      unread: !readAt || new Date(c.last_message_at) > new Date(readAt),
    };
  });
}

const THREAD_LIMIT = 200;

/** The conversation with one person (null before the first message) and its latest messages, oldest first. */
export async function getThread(userId: string, partnerId: string): Promise<{ id: string | null; messages: Message[] }> {
  const db = await userDb();
  const [a, b] = userId < partnerId ? [userId, partnerId] : [partnerId, userId];
  const conv = await db.from("conversations").select("id").eq("user_a", a).eq("user_b", b).maybeSingle();
  if (conv.error) throw new Error(`Loading messages failed: ${conv.error.message}`);
  if (!conv.data) return { id: null, messages: [] };

  const { data, error } = await db
    .from("messages")
    .select("id, sender_id, kind, body, trade_id, created_at")
    .eq("conversation_id", conv.data.id)
    .order("created_at", { ascending: false })
    .limit(THREAD_LIMIT);
  if (error) throw new Error(`Loading messages failed: ${error.message}`);
  const messages: Message[] = data.reverse().flatMap((m) => {
    const kind = parseKind(m.kind);
    if (!kind) return [];
    return [{ id: m.id, senderId: m.sender_id, mine: m.sender_id === userId, kind, body: m.body, tradeId: m.trade_id, createdAt: m.created_at }];
  });
  return { id: conv.data.id, messages };
}

/** Marks the conversation read for the signed-in user. */
export async function markRead(conversationId: string): Promise<void> {
  const db = await userDb();
  const { error } = await db.rpc("mark_conversation_read", { p_conversation: conversationId });
  if (error) console.error("[messages] marking read failed:", error.message);
}

/** How many conversations have messages the signed-in user hasn't seen (for the header). */
export async function countUnreadConversations(): Promise<number> {
  const db = await userDb();
  const { data, error } = await db.rpc("unread_conversation_count");
  if (error) {
    console.error("[messages] counting unread failed:", error.message);
    return 0;
  }
  return data ?? 0;
}
