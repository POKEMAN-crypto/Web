import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { profileHref } from "@/lib/profiles/model";
import { getMyProfile, getProfileByUsername } from "@/lib/profiles/queries";
import { parsePocketKey, pocketKey } from "@/lib/trades/model";
import { getReceivingBinders, getTradeableCards } from "@/lib/trades/queries";
import { TradeBuilder } from "./trade-builder";

export const metadata: Metadata = {
  title: "New trade offer",
  robots: { index: false },
};

type Props = PageProps<"/trades/new">;

export default function NewTradePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Loading cards…</p>}>
      <NewTradeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function NewTradeContent({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const to = typeof params.to === "string" ? params.to : "";
  const want = typeof params.want === "string" ? params.want : "";
  const user = await requireUser(`/trades/new?to=${encodeURIComponent(to)}${want ? `&want=${encodeURIComponent(want)}` : ""}`);

  const [me, partner] = await Promise.all([getMyProfile(), getProfileByUsername(to)]);
  if (!partner) notFound();
  if (partner.id === user.id) redirect("/trades");
  if (!me) {
    return (
      <div className="max-w-xl space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Trade with @{partner.username}</h1>
        <p className="text-muted">
          Pick a username first, so @{partner.username} can see who the offer is from.{" "}
          <Link href="/profile" className="text-foreground underline underline-offset-2">
            Choose a username
          </Link>
        </p>
      </div>
    );
  }

  const [mine, theirs, binders] = await Promise.all([getTradeableCards(user.id), getTradeableCards(partner.id), getReceivingBinders()]);
  const wanted = parsePocketKey(want);
  const initialAsk = wanted && theirs.some((c) => pocketKey(c) === pocketKey(wanted)) ? [pocketKey(wanted)] : [];

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/trades" className="hover:text-foreground">
          Trades
        </Link>
        <span aria-hidden="true"> / </span>
        <Link href={profileHref(partner.username)} className="hover:text-foreground">
          @{partner.username}
        </Link>
      </nav>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Trade with {partner.display_name ?? `@${partner.username}`}</h1>
        <p className="text-sm text-muted">
          Pick cards to give and cards to ask for. Nothing moves until @{partner.username} accepts; you can cancel the offer before then.
        </p>
      </header>
      <TradeBuilder partnerUsername={partner.username} mine={mine} theirs={theirs} binders={binders} initialAsk={initialAsk} />
    </div>
  );
}
