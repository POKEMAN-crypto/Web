import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BinderHeading } from "@/components/binders/binder-heading";
import { getCurrentUser } from "@/lib/auth";
import { parseBookPosition } from "@/lib/binders/model";
import { getBinderByLink, getVisibleBinder } from "@/lib/binders/queries";
import { BinderBook } from "../../binders/[binderId]/binder-book";

type Props = PageProps<"/share/[token]">;

// Share links are private by nature: keep them out of search engines.
export const metadata: Metadata = {
  title: "Shared binder",
  robots: { index: false, follow: false },
};

export default function SharedBinderPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Opening binder…</p>}>
      <SharedBinder params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SharedBinder({ params, searchParams }: Props) {
  const binder = await getBinderByLink((await params).token);
  if (!binder) {
    return (
      <div className="mx-auto max-w-md space-y-3 py-10 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">This link doesn’t work</h1>
        <p className="text-muted">The owner may have turned it off or made a new one. Ask them for the current link.</p>
        <Link href="/" className="inline-block text-accent hover:underline">
          Go to the home page
        </Link>
      </div>
    );
  }

  const user = await getCurrentUser();
  const mine = user ? (await getVisibleBinder(binder.id))?.owner_id === user.id : false;
  const position = parseBookPosition((await searchParams).page, binder.page_count);

  return (
    <div className="space-y-5">
      {mine && (
        <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
          This is the share link to your binder; this is what people with the link see.{" "}
          <Link href={`/binders/${binder.id}`} className="text-accent hover:underline">
            Open it to edit
          </Link>
        </p>
      )}
      <BinderHeading
        name={binder.name}
        coverColor={binder.cover_color}
        cardCount={binder.slots.length}
        pockets={binder.pockets}
        pageCount={binder.page_count}
        ownerUsername={binder.owner_username}
      />
      <BinderBook
        pockets={binder.pockets}
        pageCount={binder.page_count}
        coverColor={binder.cover_color}
        coverDesign={binder.cover_design}
        name={binder.name}
        slots={binder.slots}
        targets={binder.targets}
        badges={binder.badges}
        initialPosition={position}
      />
    </div>
  );
}
