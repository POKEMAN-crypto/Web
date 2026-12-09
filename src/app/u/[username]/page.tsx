import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BinderTile } from "@/components/binders/binder-tile";
import { ShareButtons } from "@/components/ui/share-buttons";
import { getCurrentUser } from "@/lib/auth";
import { listPublicBinders } from "@/lib/binders/queries";
import { profileHref } from "@/lib/profiles/model";
import { getProfileByUsername } from "@/lib/profiles/queries";
import { siteUrl } from "@/lib/supabase/env";

type Props = PageProps<"/u/[username]">;

// Profiles are public but not meant for search engines yet.
export const metadata: Metadata = {
  title: "Collector",
  robots: { index: false },
};

export default function ProfilePage({ params }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Loading profile…</p>}>
      <ProfileContent params={params} />
    </Suspense>
  );
}

async function ProfileContent({ params }: Pick<Props, "params">) {
  const profile = await getProfileByUsername((await params).username);
  if (!profile) notFound();
  const [user, binders] = await Promise.all([getCurrentUser(), listPublicBinders(profile.id)]);
  const mine = user?.id === profile.id;
  const name = profile.display_name ?? `@${profile.username}`;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-amber-600 text-xl font-semibold uppercase text-accent-contrast"
          >
            {profile.username[0]}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{name}</h1>
            <p className="text-sm text-muted">
              {profile.display_name ? `@${profile.username} · ` : ""}
              {binders.length} public {binders.length === 1 ? "binder" : "binders"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButtons url={`${siteUrl()}${profileHref(profile.username)}`} title={`${name} on TCG Binder`} copyLabel="Copy profile link" />
          {mine ? (
            <Link href="/profile" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2">
              Edit profile
            </Link>
          ) : (
            <Link
              href={`/trades/new?to=${encodeURIComponent(profile.username)}`}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              Offer a trade
            </Link>
          )}
        </div>
      </header>

      {binders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted sm:p-8">
          {mine ? (
            <>
              No public binders yet. Open a binder, choose <strong className="text-foreground">Share</strong> and switch on{" "}
              <strong className="text-foreground">Show on my profile</strong>.
            </>
          ) : (
            "No public binders yet."
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
          {binders.map((b) => (
            <li key={b.id}>
              <BinderTile
                href={`/binders/${b.id}`}
                name={b.name}
                coverColor={b.cover_color}
                coverDesign={b.cover_design}
                goal={b.goal_count > 0 ? { have: b.card_count, need: b.goal_count } : undefined}
                badges={b.badges}
                cardCount={b.card_count}
                capacity={b.page_count * b.pockets}
                pockets={b.pockets}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
