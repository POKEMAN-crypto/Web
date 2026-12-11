import { profileHref, type PublicProfile } from "@/lib/profiles/model";

const KINDS = ["friend_request", "friend_accepted", "trade_offer", "trade_accepted", "trade_declined", "trade_cancelled", "binder_shared"] as const;
export type NotificationKind = (typeof KINDS)[number];

export function parseNotificationKind(value: string): NotificationKind | null {
  return (KINDS as readonly string[]).includes(value) ? (value as NotificationKind) : null;
}

export interface Notification {
  id: string;
  kind: NotificationKind;
  actor: PublicProfile;
  binder: { id: string; name: string } | null;
  createdAt: string;
  unread: boolean;
}

/** What happened, after the person's name. */
export function notificationText(n: Pick<Notification, "kind" | "binder">): string {
  switch (n.kind) {
    case "friend_request":
      return "sent you a friend request";
    case "friend_accepted":
      return "accepted your friend request";
    case "trade_offer":
      return "offered you a trade";
    case "trade_accepted":
      return "accepted your trade";
    case "trade_declined":
      return "declined your trade";
    case "trade_cancelled":
      return "withdrew their trade offer";
    case "binder_shared":
      return n.binder ? `shared the binder “${n.binder.name}” with you` : "shared a binder with you";
  }
}

/** Where the notification leads. */
export function notificationHref(n: Pick<Notification, "kind" | "actor" | "binder">): string {
  if (n.kind.startsWith("trade_")) return "/trades";
  if (n.kind === "binder_shared") return n.binder ? `/binders/${n.binder.id}` : "/collection";
  return profileHref(n.actor.username);
}
