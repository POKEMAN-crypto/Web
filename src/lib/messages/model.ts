// Messages between collectors. The database enforces the same limits
// (profile details and messages migration).

export const MESSAGE_MAX = 2000;

export type MessageKind = "text" | "trade_offer" | "trade_accepted" | "trade_declined" | "trade_cancelled";

const KINDS: readonly MessageKind[] = ["text", "trade_offer", "trade_accepted", "trade_declined", "trade_cancelled"];

export function parseKind(value: string | null): MessageKind | null {
  return (KINDS as readonly (string | null)[]).includes(value) ? (value as MessageKind) : null;
}

export interface Message {
  id: string;
  senderId: string;
  /** True when the signed-in user sent it. */
  mine: boolean;
  kind: MessageKind;
  body: string | null;
  tradeId: string | null;
  createdAt: string;
}

/** A message body from untrusted input: trimmed, 1–2000 characters; null if empty or too long. */
export function parseMessageBody(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const body = value.replace(/\r\n?/g, "\n").trim();
  if (!body || [...body].length > MESSAGE_MAX) return null;
  return body;
}

/** One line for the inbox: the latest message, from the signed-in user's side. */
export function previewText(kind: MessageKind | null, body: string | null, mine: boolean): string {
  switch (kind) {
    case "text":
      return `${mine ? "You: " : ""}${(body ?? "").replace(/\s+/g, " ")}`;
    case "trade_offer":
      return mine ? "You sent a trade offer" : "Sent you a trade offer";
    case "trade_accepted":
      return mine ? "You accepted the trade" : "Accepted the trade";
    case "trade_declined":
      return mine ? "You declined the trade" : "Declined the trade";
    case "trade_cancelled":
      return mine ? "You withdrew the trade offer" : "Withdrew the trade offer";
    default:
      return "";
  }
}

/** What a trade event says in the chat. */
export function tradeEventText(kind: Exclude<MessageKind, "text" | "trade_offer">, mine: boolean): string {
  const who = mine ? "You" : "They";
  if (kind === "trade_accepted") return `${who} accepted the trade. The cards have swapped binders.`;
  if (kind === "trade_declined") return `${who} declined the trade.`;
  return `${who} withdrew the trade offer.`;
}
