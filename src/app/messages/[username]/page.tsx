import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnswerOffer, CancelOffer } from "@/app/trades/trade-answer";
import { CardImage } from "@/components/cards/card-image";
import { Avatar } from "@/components/profiles/avatar";
import { Flag } from "@/components/profiles/flag";
import { LocalTime } from "@/components/ui/local-time";
import { requireUser } from "@/lib/auth";
import { tradeEventText, type Message } from "@/lib/messages/model";
import { getThread, markRead } from "@/lib/messages/queries";
import { profileHref, profileName, type PublicProfile } from "@/lib/profiles/model";
import { getProfileByUsername } from "@/lib/profiles/queries";
import { statusLabel, type Trade, type TradeCard } from "@/lib/trades/model";
import { getReceivingBinders, getTradesById, type BinderChoice } from "@/lib/trades/queries";
import { LiveRefresh } from "../live-refresh";
import { Composer } from "./composer";
import { ThreadScroller } from "./thread-scroller";

type Props = PageProps<"/messages/[username]">;

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false },
};

export default function ConversationPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<p className="text-muted">Loading messages…</p>}>
        <Conversation params={params} />
      </Suspense>
    </div>
  );
}

async function Conversation({ params }: Pick<Props, "params">) {
  const { username } = await params;
  const user = await requireUser(`/messages/${encodeURIComponent(username)}`);
  const partner = await getProfileByUsername(username);
  if (!partner || partner.id === user.id) notFound();

  const thread = await getThread(user.id, partner.id);
  if (thread.id) await markRead(thread.id);
  const tradeIds = thread.messages.flatMap((m) => (m.tradeId ? [m.tradeId] : []));
  const trades = await getTradesById(user.id, tradeIds);
  const needsBinders = [...trades.values()].some((t) => t.status === "pending" && !t.outgoing);
  const binders = needsBinders ? await getReceivingBinders() : [];
  const name = profileName(partner);

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <LiveRefresh />
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Link href="/messages" className="-ml-1 rounded-md px-1.5 py-1 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="All messages">
          <span aria-hidden="true">←</span>
        </Link>
        <Link href={profileHref(partner.username)} className="flex min-w-0 flex-1 items-center gap-3 rounded-md">
          <Avatar profile={partner} className="h-10 w-10 text-base" />
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="truncate font-semibold">{name}</span>
              {partner.country && <Flag code={partner.country} />}
            </span>
            <span className="block truncate text-xs text-muted">@{partner.username}</span>
          </span>
        </Link>
        <Link
          href={`/trades/new?to=${encodeURIComponent(partner.username)}`}
          className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
        >
          Offer a trade
        </Link>
      </header>

      <ThreadScroller lastId={thread.messages.at(-1)?.id ?? ""}>
        {thread.messages.length === 0 ? (
          <p className="m-auto max-w-xs text-center text-sm text-muted">
            No messages yet. Say hello to {name}, or offer a trade: offers show up here too.
          </p>
        ) : (
          <ol className="space-y-1.5" aria-label={`Messages with ${name}`}>
            {thread.messages.map((m, i) => (
              <MessageItem key={m.id} message={m} previous={thread.messages[i - 1]} partner={partner} trade={m.tradeId ? trades.get(m.tradeId) : undefined} binders={binders} />
            ))}
          </ol>
        )}
      </ThreadScroller>

      <Composer username={partner.username} name={name} />
    </div>
  );
}

function MessageItem({
  message: m,
  previous,
  partner,
  trade,
  binders,
}: {
  message: Message;
  previous: Message | undefined;
  partner: PublicProfile;
  trade: Trade | undefined;
  binders: BinderChoice[];
}) {
  const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
  const dayDivider = newDay && (
    <li aria-hidden="true" className="py-2 text-center text-xs text-muted">
      <LocalTime iso={m.createdAt} format="day" />
    </li>
  );

  if (m.kind === "text") {
    const grouped = !newDay && previous?.senderId === m.senderId && previous.kind === "text";
    return (
      <>
        {dayDivider}
        <li className={`flex ${m.mine ? "justify-end" : "justify-start"} ${grouped ? "" : "pt-1.5"}`}>
          <div
            className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug ${
              m.mine ? "rounded-br-md bg-accent text-accent-contrast" : "rounded-bl-md bg-surface-2"
            }`}
          >
            <span className="sr-only">{m.mine ? "You" : profileName(partner)}: </span>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
            <LocalTime iso={m.createdAt} format="time" className={`mt-0.5 block text-right text-[11px] ${m.mine ? "text-accent-contrast/70" : "text-muted"}`} />
          </div>
        </li>
      </>
    );
  }

  if (m.kind === "trade_offer") {
    return (
      <>
        {dayDivider}
        <li className={`flex pt-2 ${m.mine ? "justify-end" : "justify-start"}`}>
          <TradeOfferCard trade={trade} mine={m.mine} createdAt={m.createdAt} binders={binders} />
        </li>
      </>
    );
  }

  return (
    <>
      {dayDivider}
      <li className="py-1.5 text-center text-xs text-muted">
        {tradeEventText(m.kind, m.mine)} <LocalTime iso={m.createdAt} format="time" />
      </li>
    </>
  );
}

function TradeOfferCard({ trade, mine, createdAt, binders }: { trade: Trade | undefined; mine: boolean; createdAt: string; binders: BinderChoice[] }) {
  if (!trade) {
    return <div className="rounded-2xl border border-border px-4 py-3 text-sm text-muted">A trade offer that is no longer available.</div>;
  }
  // Seen from the signed-in user.
  const youGive = trade.outgoing ? trade.gives : trade.asks;
  const youGet = trade.outgoing ? trade.asks : trade.gives;
  const pending = trade.status === "pending";

  return (
    <article className="w-full max-w-md space-y-3 rounded-2xl border border-accent/40 bg-background p-4" aria-label="Trade offer">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{mine ? "You sent a trade offer" : "Trade offer for you"}</h3>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
            pending ? "bg-accent/15 text-accent" : trade.status === "accepted" ? "bg-emerald-500/15 text-emerald-400" : "bg-surface-2 text-muted"
          }`}
        >
          {statusLabel(trade.status)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MiniCards label="You give" cards={youGive} />
        <MiniCards label="You get" cards={youGet} />
      </div>
      {pending &&
        (trade.outgoing ? (
          <CancelOffer tradeId={trade.id} />
        ) : (
          <AnswerOffer tradeId={trade.id} getsCards={youGet.length} gives={youGive.length} binders={binders} />
        ))}
      <p className="flex justify-between gap-3 text-xs text-muted">
        <LocalTime iso={createdAt} format="time" />
        <Link href="/trades" className="underline-offset-2 hover:text-foreground hover:underline">
          See all trades
        </Link>
      </p>
    </article>
  );
}

const SHOWN = 4;

function MiniCards({ label, cards }: { label: string; cards: TradeCard[] }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-xs text-muted">
        {label} {cards.length > 0 && <span>({cards.length})</span>}
      </p>
      {cards.length === 0 ? (
        <p className="text-sm text-muted">Nothing</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {cards.slice(0, SHOWN).map((c, i) => (
            <li key={`${c.card.id}-${i}`} className="w-12" title={c.card.display_name}>
              <CardImage imageUrl={c.card.image_url} imageSource={c.card.image_source} alt={c.card.display_name} quality="low" sizes="48px" />
            </li>
          ))}
          {cards.length > SHOWN && (
            <li className="flex w-12 items-center justify-center rounded-md border border-border text-xs text-muted">+{cards.length - SHOWN}</li>
          )}
        </ul>
      )}
    </div>
  );
}
