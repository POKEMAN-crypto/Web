import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LiveRefresh } from "@/app/messages/live-refresh";
import { FriendButton } from "@/components/friends/friend-button";
import { Avatar } from "@/components/profiles/avatar";
import { LocalTime } from "@/components/ui/local-time";
import { requireUser } from "@/lib/auth";
import { getFriendStates } from "@/lib/friends/queries";
import { notificationHref, notificationText } from "@/lib/notifications/model";
import { listNotifications } from "@/lib/notifications/queries";
import { profileName } from "@/lib/profiles/model";
import { MarkRead, NewDot } from "./mark-read";

export const metadata: Metadata = {
  title: "Notifications",
  robots: { index: false },
};

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Notifications</h1>
      <Suspense fallback={<p className="text-muted">Loading notifications…</p>}>
        <NotificationList />
      </Suspense>
    </div>
  );
}

async function NotificationList() {
  const user = await requireUser("/notifications");
  const notifications = await listNotifications(user.id);
  const requests = notifications.filter((n) => n.kind === "friend_request");
  const requesters = requests.map((n) => n.actor.id);
  const states = await getFriendStates(user.id, requesters);
  // Only a person's latest request can be answered.
  const answerable = new Map<string, string>();
  for (const n of requests) {
    if (states.get(n.actor.id) === "incoming" && !answerable.has(n.actor.id)) answerable.set(n.actor.id, n.id);
  }

  return (
    <>
      <LiveRefresh seconds={20} />
      {notifications.some((n) => n.unread) && <MarkRead until={notifications[0].createdAt} />}
      {notifications.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
          Nothing yet. Friend requests, trade offers and binders shared with you show up here.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {notifications.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-surface-2">
              <Link href={notificationHref(n)} className="flex min-w-0 flex-1 basis-56 items-center gap-3 rounded-md">
                <Avatar profile={n.actor} className="h-10 w-10 text-base" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm">
                    <span className="font-semibold">{profileName(n.actor)}</span> {notificationText(n)}
                  </span>
                  <LocalTime iso={n.createdAt} format="dayTime" className="block min-h-4 text-xs text-muted" />
                </span>
                <NewDot unread={n.unread} />
              </Link>
              {answerable.get(n.actor.id) === n.id && <FriendButton userId={n.actor.id} name={profileName(n.actor)} state="incoming" />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
