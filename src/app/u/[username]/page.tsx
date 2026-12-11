import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeShelf } from "@/components/badges/badge-shelf";
import { BinderTile } from "@/components/binders/binder-tile";
import { FriendButton } from "@/components/friends/friend-button";
import { Avatar } from "@/components/profiles/avatar";
import { Flag } from "@/components/profiles/flag";
import { ShareButtons } from "@/components/ui/share-buttons";
import { getCurrentUser } from "@/lib/auth";
import { listBadgesOf } from "@/lib/badges/queries";
import { listPublicBinders } from "@/lib/binders/queries";
import { getFriendStates } from "@/lib/friends/queries";
import { countryName } from "@/lib/profiles/countries";
import { profileHref, profileImageUrl, profileName } from "@/lib/profiles/model";
import { getProfileByUsername } from "@/lib/profiles/queries";
import { SITE_NAME } from "@/lib/site";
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

const joinedFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });

async function ProfileContent({ params }: Pick<Props, "params">) {
  const profile = await getProfileByUsername((await params).username);
  if (!profile) notFound();
  const [user, binders, badges] = await Promise.all([getCurrentUser(), listPublicBinders(profile.id), listBadgesOf(profile.id)]);
  const mine = user?.id === profile.id;
  const friendStates = user && !mine ? await getFriendStates(user.id, [profile.id]) : null;
  const name = profileName(profile);
  const banner = profileImageUrl(profile.banner_path);
  const country = countryName(profile.country);

  return (
    <div className="space-y-8">
      <header>
        <div className="aspect-[3/1] max-h-64 w-full overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-surface-2 via-surface to-amber-950/40 sm:aspect-[4/1]">
          {banner && <Image src={banner} alt="" width={1500} height={500} unoptimized priority className="h-full w-full object-cover" />}
        </div>
        <div className="px-1 sm:px-4">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-3 sm:-mt-14">
            <Avatar profile={profile} className="h-20 w-20 text-3xl ring-4 ring-background sm:h-28 sm:w-28 sm:text-4xl" />
            <div className="flex flex-wrap items-center gap-2 pb-1">
              {mine ? (
                <Link href="/profile" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2">
                  Edit profile
                </Link>
              ) : (
                <>
                  {friendStates ? (
                    <FriendButton userId={profile.id} name={name} state={friendStates.get(profile.id) ?? "none"} />
                  ) : (
                    <Link
                      href={`/login?next=${encodeURIComponent(profileHref(profile.username))}`}
                      className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2"
                    >
                      Add friend
                    </Link>
                  )}
                  <Link
                    href={`/messages/${encodeURIComponent(profile.username)}`}
                    className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2"
                  >
                    Message
                  </Link>
                  <Link
                    href={`/trades/new?to=${encodeURIComponent(profile.username)}`}
                    className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                  >
                    Offer a trade
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="mt-3 space-y-3">
            <div className="min-w-0">
              <h1 className="flex min-w-0 items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                <span className="truncate">{name}</span>
                {profile.country && <Flag code={profile.country} className="h-4 w-6 sm:h-5 sm:w-[30px]" />}
              </h1>
              <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-muted">
                <span>@{profile.username}</span>
                {country && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{country}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Joined {joinedFormat.format(new Date(profile.created_at))}</span>
              </p>
            </div>
            {profile.bio && <p className="max-w-prose whitespace-pre-line break-words text-[15px] leading-relaxed">{profile.bio}</p>}
            {mine && !profile.bio && !profile.avatar_path && (
              <p className="text-sm text-muted">
                <Link href="/profile" className="text-foreground underline underline-offset-2">
                  Add a picture, banner and bio
                </Link>{" "}
                so other collectors know who you are.
              </p>
            )}
            <ShareButtons url={`${siteUrl()}${profileHref(profile.username)}`} title={`${name} on ${SITE_NAME}`} copyLabel="Copy profile link" />
          </div>
        </div>
      </header>

      {badges.length > 0 && (
        <section aria-labelledby="badges-heading" className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="badges-heading" className="text-lg font-semibold">
              Badges <span className="font-normal text-muted">({badges.length})</span>
            </h2>
            <Link href={`${profileHref(profile.username)}/badges`} className="text-sm text-accent underline-offset-2 hover:underline">
              Open the Badge Box
            </Link>
          </div>
          <BadgeShelf badges={badges} href={`${profileHref(profile.username)}/badges`} />
        </section>
      )}

      <section aria-labelledby="binders-heading" className="space-y-4">
        <h2 id="binders-heading" className="text-lg font-semibold">
          Public binders <span className="font-normal text-muted">({binders.length})</span>
        </h2>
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
      </section>
    </div>
  );
}
