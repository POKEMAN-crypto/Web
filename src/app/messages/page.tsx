import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/profiles/avatar";
import { LocalTime } from "@/components/ui/local-time";
import { requireUser } from "@/lib/auth";
import { previewText } from "@/lib/messages/model";
import { listConversations } from "@/lib/messages/queries";
import { profileName } from "@/lib/profiles/model";
import { LiveRefresh } from "./live-refresh";

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false },
};

export default function MessagesPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Messages</h1>
        <p className="text-sm text-muted">
          Chats with other collectors. Trade offers you send or get show up here too.{" "}
          <Link href="/people" className="text-foreground underline underline-offset-2">
            Find a collector
          </Link>{" "}
          to start one.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading messages…</p>}>
        <Inbox />
      </Suspense>
    </div>
  );
}

async function Inbox() {
  await requireUser("/messages");
  const conversations = await listConversations();

  if (conversations.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
        No messages yet. Open someone’s profile and choose <strong className="text-foreground">Message</strong>.
      </p>
    );
  }

  return (
    <>
      <LiveRefresh />
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
        {conversations.map((c) => {
          const name = c.partner ? profileName(c.partner) : "A collector who left";
          const preview = previewText(c.lastKind, c.lastBody, c.lastFromMe);
          const row = (
            <>
              <Avatar profile={c.partner} className="h-11 w-11 text-lg" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={`truncate ${c.unread ? "font-semibold" : "font-medium"}`}>{name}</span>
                  <LocalTime iso={c.lastMessageAt} format="dayTime" className="shrink-0 text-xs text-muted" />
                </span>
                <span className={`mt-0.5 block truncate text-sm ${c.unread ? "text-foreground" : "text-muted"}`}>{preview}</span>
              </span>
              {c.unread && (
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent">
                  <span className="sr-only">Unread</span>
                </span>
              )}
            </>
          );
          return (
            <li key={c.id}>
              {c.partner ? (
                <Link href={`/messages/${encodeURIComponent(c.partner.username)}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
                  {row}
                </Link>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3 opacity-70">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
