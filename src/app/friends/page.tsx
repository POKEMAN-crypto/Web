import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LiveRefresh } from "@/app/messages/live-refresh";
import { FriendButton } from "@/components/friends/friend-button";
import { PeopleResults, PeopleSearchForm, parsePeopleQuery } from "@/components/friends/people-search";
import { PersonList, PersonRow } from "@/components/friends/person-row";
import { requireUser } from "@/lib/auth";
import { listFriends } from "@/lib/friends/queries";
import { profileName } from "@/lib/profiles/model";
import { getMyProfile } from "@/lib/profiles/queries";

export const metadata: Metadata = {
  title: "Friends",
  robots: { index: false },
};

export default function FriendsPage({ searchParams }: PageProps<"/friends">) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Friends</h1>
      <Suspense fallback={<p className="text-muted">Loading friends…</p>}>
        <FriendsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const linkButton = "rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-surface-2";

async function FriendsContent({ searchParams }: Pick<PageProps<"/friends">, "searchParams">) {
  const user = await requireUser("/friends");
  const profile = await getMyProfile();
  if (!profile) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
        <Link href="/profile" className="text-foreground underline underline-offset-2">
          Pick a username
        </Link>{" "}
        first, so other collectors can find you and add you.
      </p>
    );
  }

  const query = parsePeopleQuery((await searchParams).q);
  const { friends, incoming, outgoing } = await listFriends(user.id);

  return (
    <div className="space-y-8">
      <LiveRefresh seconds={20} />
      <div className="space-y-4">
        <PeopleSearchForm action="/friends" query={query} />
        {query && (
          <section aria-label={`Collectors matching ${query}`} className="space-y-2">
            <PeopleResults query={query} />
            <Link href="/friends" className="inline-block text-sm text-muted underline underline-offset-2 hover:text-foreground">
              Clear search
            </Link>
          </section>
        )}
      </div>

      {incoming.length > 0 && (
        <Section title="Friend requests" count={incoming.length}>
          <PersonList>
            {incoming.map((p) => (
              <PersonRow key={p.id} profile={p}>
                <FriendButton userId={p.id} name={profileName(p)} state="incoming" />
              </PersonRow>
            ))}
          </PersonList>
        </Section>
      )}

      <Section title="Your friends" count={friends.length}>
        {friends.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
            No friends yet. Search for a collector above and send them a friend request.
          </p>
        ) : (
          <PersonList>
            {friends.map((p) => (
              <PersonRow key={p.id} profile={p}>
                <Link href={`/messages/${encodeURIComponent(p.username)}`} className={linkButton} aria-label={`Message ${profileName(p)}`}>
                  Message
                </Link>
                <Link href={`/trades/new?to=${encodeURIComponent(p.username)}`} className={linkButton} aria-label={`Trade with ${profileName(p)}`}>
                  Trade
                </Link>
                <FriendButton userId={p.id} name={profileName(p)} state="friends" />
              </PersonRow>
            ))}
          </PersonList>
        )}
      </Section>

      {outgoing.length > 0 && (
        <Section title="Requests you sent" count={outgoing.length}>
          <PersonList>
            {outgoing.map((p) => (
              <PersonRow key={p.id} profile={p}>
                <FriendButton userId={p.id} name={profileName(p)} state="outgoing" />
              </PersonRow>
            ))}
          </PersonList>
        </Section>
      )}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">
        {title} {count > 0 && <span className="font-normal text-muted">({count})</span>}
      </h2>
      {children}
    </section>
  );
}
