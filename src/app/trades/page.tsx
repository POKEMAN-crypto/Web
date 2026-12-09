import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TradeCardList } from "@/components/trades/trade-card-list";
import { requireUser } from "@/lib/auth";
import { profileHref } from "@/lib/profiles/model";
import { statusLabel, type Trade } from "@/lib/trades/model";
import { getReceivingBinders, listMyTrades, type BinderChoice } from "@/lib/trades/queries";
import { AnswerOffer, CancelOffer } from "./trade-answer";

export const metadata: Metadata = {
  title: "Trades",
  robots: { index: false },
};

export default function TradesPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Trades</h1>
        <p className="text-sm text-muted">
          Offer cards from your binders for someone else’s. When they accept, the cards swap binders.{" "}
          <Link href="/people" className="text-foreground underline underline-offset-2">
            Find a collector
          </Link>{" "}
          to start a trade.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading trades…</p>}>
        <TradesContent />
      </Suspense>
    </div>
  );
}

async function TradesContent() {
  await requireUser("/trades");
  const [trades, binders] = await Promise.all([listMyTrades(), getReceivingBinders()]);
  const incoming = trades.filter((t) => !t.outgoing && t.status === "pending");
  const outgoing = trades.filter((t) => t.outgoing && t.status === "pending");
  const done = trades.filter((t) => t.status !== "pending");

  return (
    <>
      <Section title="Offers for you" count={incoming.length} empty="No offers waiting for you.">
        {incoming.map((t) => (
          <TradeCard key={t.id} trade={t} binders={binders} />
        ))}
      </Section>
      <Section title="Your offers" count={outgoing.length} empty="You have no offers waiting for an answer.">
        {outgoing.map((t) => (
          <TradeCard key={t.id} trade={t} binders={binders} />
        ))}
      </Section>
      {done.length > 0 && (
        <Section title="Finished" count={done.length} empty="">
          {done.map((t) => (
            <TradeCard key={t.id} trade={t} binders={binders} />
          ))}
        </Section>
      )}
    </>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">
        {title} {count > 0 && <span className="text-muted">({count})</span>}
      </h2>
      {count === 0 ? <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted">{empty}</p> : <ul className="space-y-4">{children}</ul>}
    </section>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

function TradeCard({ trade, binders }: { trade: Trade; binders: BinderChoice[] }) {
  const who = trade.partner.username ? (
    <Link href={profileHref(trade.partner.username)} className="font-medium text-foreground hover:underline">
      @{trade.partner.username}
    </Link>
  ) : (
    <span className="font-medium text-foreground">A collector who left</span>
  );
  // Seen from the signed-in user: what they give and what they get.
  const youGive = trade.outgoing ? trade.gives : trade.asks;
  const youGet = trade.outgoing ? trade.asks : trade.gives;

  return (
    <li className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted">
        <p>
          {trade.outgoing ? <>You offered {who} a trade</> : <>{who} offered you a trade</>} · {dateFormat.format(new Date(trade.createdAt))}
        </p>
        <p className={trade.status === "accepted" ? "font-medium text-foreground" : undefined}>{statusLabel(trade.status)}</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-medium">You give</h3>
          <TradeCardList cards={youGive} empty="Nothing" />
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-medium">You get</h3>
          <TradeCardList cards={youGet} empty="Nothing" />
        </div>
      </div>
      {trade.status === "pending" &&
        (trade.outgoing ? (
          <CancelOffer tradeId={trade.id} />
        ) : (
          <AnswerOffer tradeId={trade.id} getsCards={youGet.length} gives={youGive.length} binders={binders} />
        ))}
    </li>
  );
}
