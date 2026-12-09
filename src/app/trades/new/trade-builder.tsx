"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { CardImage } from "@/components/cards/card-image";
import { variantLabel } from "@/lib/binders/model";
import { normalizeText } from "@/lib/catalogue/normalize.mjs";
import { MAX_TRADE_CARDS, pocketKey, type TradeableCard } from "@/lib/trades/model";
import type { BinderChoice } from "@/lib/trades/queries";
import { sendTradeOffer } from "../actions";

interface TradeBuilderProps {
  partnerUsername: string;
  mine: TradeableCard[];
  theirs: TradeableCard[];
  binders: BinderChoice[];
  initialAsk: string[];
}

/** Two card pickers (give / ask for) and the send button. */
export function TradeBuilder({ partnerUsername, mine, theirs, binders, initialAsk }: TradeBuilderProps) {
  const router = useRouter();
  const [give, setGive] = useState<string[]>([]);
  const [ask, setAsk] = useState<string[]>(initialAsk);
  const [binderId, setBinderId] = useState(binders[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const binderSelectId = useId();
  const empty = give.length + ask.length === 0;
  const needsBinder = ask.length > 0;

  function send() {
    setError(null);
    startTransition(async () => {
      const result = await sendTradeOffer({ to: partnerUsername, give, ask, receiveBinderId: needsBinder ? binderId : null });
      if (result.ok) router.push("/trades");
      else setError(result.error);
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <CardPicker
          title="You give"
          cards={mine}
          selected={give}
          onChange={setGive}
          emptyText="Your binders are empty. Add cards to a binder first."
        />
        <CardPicker
          title={`You ask @${partnerUsername} for`}
          cards={theirs}
          selected={ask}
          onChange={setAsk}
          emptyText={`@${partnerUsername} has no cards you can see. You can still offer them cards as a gift.`}
        />
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 space-y-3 border-t border-border bg-background/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-5">
        <p className="text-sm" aria-live="polite">
          You give <strong>{give.length}</strong> {give.length === 1 ? "card" : "cards"} and ask for <strong>{ask.length}</strong>.
        </p>
        {needsBinder &&
          (binders.length === 0 ? (
            <p className="text-sm text-danger">Make a binder (not a Master Set) for the cards you get, then come back.</p>
          ) : (
            <div className="space-y-1">
              <label htmlFor={binderSelectId} className="block text-xs text-muted">
                Put the cards you get in
              </label>
              <select
                id={binderSelectId}
                value={binderId}
                onChange={(e) => setBinderId(e.target.value)}
                className="h-10 w-full max-w-xs rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none"
              >
                {binders.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={send}
            disabled={pending || empty || (needsBinder && !binderId)}
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Sending…" : "Send offer"}
          </button>
          {empty && <span className="text-sm text-muted">Pick at least one card.</span>}
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

const PAGE = 60;

interface CardPickerProps {
  title: string;
  cards: TradeableCard[];
  selected: string[];
  onChange: (keys: string[]) => void;
  emptyText: string;
}

/** A filterable grid of cards; each one toggles in or out of the trade. */
function CardPicker({ title, cards, selected, onChange, emptyText }: CardPickerProps) {
  const [query, setQuery] = useState("");
  const [binder, setBinder] = useState("");
  const [shown, setShown] = useState(PAGE);
  const filterId = useId();
  const binderId = useId();
  const headingId = useId();
  const chosen = useMemo(() => new Set(selected), [selected]);
  const full = selected.length >= MAX_TRADE_CARDS;

  const binderNames = useMemo(() => [...new Map(cards.map((c) => [c.binderId, c.binderName])).entries()], [cards]);
  const matches = useMemo(() => {
    const words = normalizeText(query).split(" ").filter(Boolean);
    return cards.filter((c) => {
      if (binder && c.binderId !== binder) return false;
      if (words.length === 0) return true;
      const text = normalizeText(`${c.card.display_name} ${c.card.set_name ?? ""}`);
      return words.every((w) => text.includes(w));
    });
  }, [cards, query, binder]);
  const chosenCards = cards.filter((c) => chosen.has(pocketKey(c)));

  function toggle(key: string) {
    if (chosen.has(key)) onChange(selected.filter((k) => k !== key));
    else if (!full) onChange([...selected, key]);
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg font-semibold">
          {title}
        </h2>
        <span className="text-sm text-muted">
          {selected.length} / {MAX_TRADE_CARDS}
        </span>
      </div>

      {chosenCards.length > 0 && (
        <ul aria-label="Picked" className="flex flex-wrap gap-2">
          {chosenCards.map((c) => (
            <li key={pocketKey(c)}>
              <button
                type="button"
                onClick={() => toggle(pocketKey(c))}
                className="rounded-full border border-accent/60 bg-accent/10 px-3 py-1 text-xs hover:bg-accent/20"
              >
                {c.card.display_name} <span aria-hidden="true">×</span>
                <span className="sr-only">, remove</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {cards.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={filterId} className="sr-only">
                Filter cards
              </label>
              <input
                id={filterId}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShown(PAGE);
                }}
                placeholder="Filter by name or set"
                autoComplete="off"
                spellCheck={false}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-focus focus:outline-none"
              />
            </div>
            {binderNames.length > 1 && (
              <div>
                <label htmlFor={binderId} className="sr-only">
                  Binder
                </label>
                <select
                  id={binderId}
                  value={binder}
                  onChange={(e) => {
                    setBinder(e.target.value);
                    setShown(PAGE);
                  }}
                  className="h-10 max-w-[12rem] rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none"
                >
                  <option value="">All binders</option>
                  {binderNames.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {full && <p className="text-xs text-muted">That’s the most for one trade.</p>}
          {matches.length === 0 ? (
            <p className="text-sm text-muted">No cards match.</p>
          ) : (
            <ul className="grid max-h-[32rem] grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-4">
              {matches.slice(0, shown).map((c) => {
                const key = pocketKey(c);
                const on = chosen.has(key);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={!on && full}
                      onClick={() => toggle(key)}
                      className={`relative block w-full rounded-lg p-1 text-left outline-offset-2 transition-colors disabled:opacity-50 ${on ? "bg-accent/15 ring-2 ring-accent" : "hover:bg-surface-2"}`}
                    >
                      <CardImage imageUrl={c.card.image_url} imageSource={c.card.image_source} alt="" quality="low" sizes="120px" />
                      {on && (
                        <span aria-hidden="true" className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-contrast shadow">
                          ✓
                        </span>
                      )}
                      <span className="mt-1 line-clamp-2 block text-xs font-medium leading-tight">{c.card.display_name}</span>
                      <span className="block truncate text-[11px] text-muted">
                        {c.condition} · {variantLabel(c.variant)} · {c.binderName}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {matches.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-2">
              Show more ({matches.length - shown} left)
            </button>
          )}
        </>
      )}
    </section>
  );
}
