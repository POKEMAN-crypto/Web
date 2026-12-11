"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { CardImage } from "@/components/cards/card-image";
import { CardSearch } from "@/components/cards/card-search";
import { Modal } from "@/components/ui/modal";
import { CONDITIONS, DEFAULT_CONDITION, MAX_CARDS_PER_ADD, availableVariants, variantLabel, type Condition, type Variant } from "@/lib/binders/model";
import type { SlotCard } from "@/lib/binders/queries";
import { MAX_COPIES } from "@/lib/boxes/model";
import { addCards } from "../actions";

interface Pick {
  card: SlotCard;
  variant: Variant;
  count: number;
}

const select = "h-10 rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none";

/** Pick cards (and how many of each) to throw into the box. */
export function AddCardsDialog({ boxId, rowCount, row: startRow, onClose }: { boxId: string; rowCount: number; row: number | null; onClose: () => void }) {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [row, setRow] = useState<number | null>(startRow);
  const [condition, setCondition] = useState<Condition>(DEFAULT_CONDITION);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const headingId = useId();
  const rowId = useId();
  const conditionId = useId();
  const ids = useMemo(() => new Set(picks.map((p) => p.card.id)), [picks]);
  const total = picks.reduce((sum, p) => sum + p.count, 0);

  function toggle(card: SlotCard) {
    setPicks((list) =>
      list.some((p) => p.card.id === card.id)
        ? list.filter((p) => p.card.id !== card.id)
        : list.length >= MAX_CARDS_PER_ADD
          ? list
          : [...list, { card, variant: availableVariants(card)[0], count: 1 }],
    );
  }
  const change = (id: string, part: Partial<Pick>) => setPicks((list) => list.map((p) => (p.card.id === id ? { ...p, ...part } : p)));

  function add() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await addCards({ boxId, row, condition, cards: picks.map((p) => ({ cardId: p.card.id, variant: p.variant, count: p.count })) });
        if (result.ok) onClose();
        else setError(result.error);
      } catch {
        setError("That didn't work. Check your connection and try again.");
      }
    });
  }

  return (
    <Modal title="Throw in cards" onClose={onClose} wide>
      <div className="space-y-4">
        <CardSearch
          onPick={toggle}
          selected={{ ids, full: picks.length >= MAX_CARDS_PER_ADD }}
          hint="Tap every card you want to throw in. Search again to add more."
        />

        {picks.length > 0 && (
          <section aria-labelledby={headingId} className="sticky bottom-0 -mx-1 space-y-3 rounded-xl border border-accent/40 bg-surface p-3 shadow-lg sm:p-4">
            <h3 id={headingId} className="text-sm font-semibold">
              {total} {total === 1 ? "card" : "cards"} to throw in
            </h3>
            <ul className="max-h-32 space-y-2 overflow-y-auto pr-1">
              {picks.map(({ card, variant, count }) => {
                const variants = availableVariants(card);
                return (
                  <li key={card.id} className="flex items-center gap-2 sm:gap-3">
                    <div className="w-9 shrink-0">
                      <CardImage imageUrl={card.image_url} imageSource={card.image_source} alt="" quality="low" sizes="36px" />
                    </div>
                    <span className="min-w-0 flex-1 truncate text-sm">{card.display_name}</span>
                    {variants.length > 1 && (
                      <select
                        aria-label={`Version of ${card.display_name}`}
                        value={variant}
                        onChange={(e) => change(card.id, { variant: variants.find((v) => v === e.target.value) ?? variants[0] })}
                        className="h-8 max-w-24 rounded-md border border-border bg-background px-1.5 text-xs focus:border-focus focus:outline-none"
                      >
                        {variants.map((v) => (
                          <option key={v} value={v}>
                            {variantLabel(v)}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label={`Copies of ${card.display_name}`}
                      min={1}
                      max={MAX_COPIES}
                      value={count}
                      onChange={(e) => change(card.id, { count: Math.min(MAX_COPIES, Math.max(1, Math.floor(Number(e.target.value) || 1))) })}
                      className="h-8 w-14 rounded-md border border-border bg-background px-1.5 text-sm focus:border-focus focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => toggle(card)}
                      className="rounded-md px-2 py-1 text-muted hover:bg-surface-2 hover:text-foreground"
                      aria-label={`Remove ${card.display_name}`}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
              <div className="space-y-1">
                <label htmlFor={rowId} className="block text-xs text-muted">
                  Where
                </label>
                <select id={rowId} value={row ?? "any"} onChange={(e) => setRow(e.target.value === "any" ? null : Number(e.target.value))} className={select}>
                  <option value="any">Anywhere, at random</option>
                  {Array.from({ length: rowCount }, (_, i) => (
                    <option key={i} value={i}>
                      Back of row {i + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor={conditionId} className="block text-xs text-muted">
                  Condition (all)
                </label>
                <select
                  id={conditionId}
                  value={condition}
                  onChange={(e) => setCondition(CONDITIONS.find((c) => c.code === e.target.value)?.code ?? DEFAULT_CONDITION)}
                  className={select}
                >
                  {CONDITIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={add}
                disabled={pending}
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {pending ? "Throwing in…" : "Throw in"}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
