import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { countFriendRequests } from "@/lib/friends/queries";
import { countUnreadNotifications } from "@/lib/notifications/queries";

/** The signed-in user's header counts: waiting friend requests and unseen notifications. */
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401, headers });
  const [requests, unread] = await Promise.all([countFriendRequests(user.id), countUnreadNotifications(user.id)]);
  return NextResponse.json({ requests, unread }, { headers });
}
