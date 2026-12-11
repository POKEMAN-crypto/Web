import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BinderHeading } from "@/components/binders/binder-heading";
import { getCurrentUser, requireUser } from "@/lib/auth";
import { parseBinderId, parseBookPosition } from "@/lib/binders/model";
import { getAllSlots, getBinderSharing, getTargets, getVisibleBinder, isSharedWithMe } from "@/lib/binders/queries";
import { parseFind } from "@/lib/collection/model";
import { profileHref } from "@/lib/profiles/model";
import { getPrices } from "@/lib/prices/queries";
import { getMyProfile, getProfilesById } from "@/lib/profiles/queries";
import { siteUrl } from "@/lib/supabase/env";
import { BinderBook } from "./binder-book";
import { BinderSettings } from "./binder-settings";
import { LeaveButton } from "./leave-button";
import { ShareDialog } from "./share-dialog";

type Props = PageProps<"/binders/[binderId]">;

export const metadata: Metadata = {
  title: "Binder",
  robots: { index: false },
};

export default function BinderPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Opening binder…</p>}>
      <BinderContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function BinderContent({ params, searchParams }: Props) {
  const binderId = parseBinderId((await params).binderId);
  if (!binderId) notFound();
  const [user, binder] = await Promise.all([getCurrentUser(), getVisibleBinder(binderId)]);
  if (!binder) {
    // A private binder may have been shared with this visitor: ask them to sign in first.
    if (!user) await requireUser(`/binders/${binderId}`);
    notFound();
  }

  const query = await searchParams;
  const position = parseBookPosition(query.page, binder.page_count);
  const find = parseFind(query.find, binder.page_count, binder.pockets);
  const [slots, targets] = await Promise.all([getAllSlots(binder.id), binder.goal_count > 0 ? getTargets(binder.id) : []]);
  const prices = await getPrices([...slots, ...targets].flatMap((s) => s.card.cardmarket_id ?? []));

  if (user?.id === binder.owner_id) {
    const [sharing, profile] = await Promise.all([getBinderSharing(binder.id), getMyProfile()]);
    return (
      <div className="space-y-5">
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <Link href="/collection" className="hover:text-foreground">
            Collection
          </Link>
        </nav>
        <BinderHeading name={binder.name} coverColor={binder.cover_color} cardCount={binder.card_count} pockets={binder.pockets} pageCount={binder.page_count}>
          <div className="flex flex-wrap items-center gap-2">
            <ShareDialog
              binderId={binder.id}
              binderName={binder.name}
              isPublic={binder.is_public}
              ownerUsername={profile?.username ?? null}
              people={sharing.people}
              linkUrl={sharing.linkToken ? `${siteUrl()}/share/${sharing.linkToken}` : null}
            />
            <BinderSettings
              binderId={binder.id}
              name={binder.name}
              coverColor={binder.cover_color}
              coverDesign={binder.cover_design}
              pageCount={binder.page_count}
              cardCount={binder.card_count}
              isGoal={binder.goal_count > 0}
            />
          </div>
        </BinderHeading>
        <BinderBook
          binderId={binder.id}
          pockets={binder.pockets}
          pageCount={binder.page_count}
          coverColor={binder.cover_color}
          coverDesign={binder.cover_design}
          name={binder.name}
          slots={slots}
          targets={targets}
          badges={binder.badges}
          prices={prices}
          initialPosition={position}
          find={find}
        />
      </div>
    );
  }

  // Someone else's binder: public, or shared with this visitor. Read only.
  const [owners, sharedWithMe] = await Promise.all([getProfilesById([binder.owner_id]), isSharedWithMe(binder.id)]);
  const owner = owners.get(binder.owner_id) ?? null;
  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        {owner ? (
          <Link href={profileHref(owner.username)} className="hover:text-foreground">
            @{owner.username}’s profile
          </Link>
        ) : (
          <Link href="/collection" className="hover:text-foreground">
            Binders
          </Link>
        )}
      </nav>
      <BinderHeading
        name={binder.name}
        coverColor={binder.cover_color}
        cardCount={binder.card_count}
        pockets={binder.pockets}
        pageCount={binder.page_count}
        ownerUsername={owner?.username}
      >
        <div className="flex flex-wrap items-center gap-2">
          {owner && user && (
            <Link
              href={`/trades/new?to=${encodeURIComponent(owner.username)}`}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              Offer a trade
            </Link>
          )}
          {sharedWithMe && <LeaveButton binderId={binder.id} />}
        </div>
      </BinderHeading>
      <BinderBook
        pockets={binder.pockets}
        pageCount={binder.page_count}
        coverColor={binder.cover_color}
        coverDesign={binder.cover_design}
        name={binder.name}
        slots={slots}
        targets={targets}
        badges={binder.badges}
        prices={prices}
        initialPosition={position}
        find={find}
        tradeWith={owner && user ? { username: owner.username, binderId: binder.id } : undefined}
      />
    </div>
  );
}
