// Friends: shared by pages, client components and server actions.

/** How the signed-in user stands with someone. */
export type FriendState = "none" | "outgoing" | "incoming" | "friends";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseUserId(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
}

/** A request the signed-in user declined counts as "none"; the database hides one of theirs that was declined. */
export function friendState(userId: string, row: { status: string; requested_by: string }): FriendState {
  if (row.status === "accepted") return "friends";
  if (row.status === "pending") return row.requested_by === userId ? "outgoing" : "incoming";
  return "none";
}
