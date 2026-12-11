"use client";

import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";
import { HoloCard } from "@/components/cards/holo-card";
import { PocketPrice } from "@/components/prices/price-panel";
import { Modal } from "@/components/ui/modal";
import { CONDITIONS, availableVariants, parseCondition, parseVariant, variantLabel } from "@/lib/binders/model";
import type { SlotCard } from "@/lib/binders/queries";
import type { BoxCardItem } from "@/lib/boxes/model";
import { foilFor } from "@/lib/cards/foil";
import { splitId } from "@/lib/catalogue/constants";
import type { CardPrice } from "@/lib/prices/model";
import { removeBoxItem, updateCard, type BoxResult } from "../actions";

interface BoxCardDialogProps {
  item: BoxCardItem;
  card: SlotCard;
  price: CardPrice | null;
  rowCount: number;
  /** The cards in front of and behind this one in its row. */
  previous: string | null;
  next: string | null;
  onStep: (id: string) => void;
  onMove: (id: string, row: number, before: string | null) => Promise<BoxResult>;
  onClose: () => void;
}

/** A card pulled out of the box: large and tiltable, with its details. */
export function BoxCardDialog({ item, card, price, rowCount, previous, next, onStep, onMove, onClose }: BoxCardDialogProps) {
  // Both belong to the card they came up for; the dialog stays open from card to card.
  const [confirmingId, setConfirming] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  const confirming = confirmingId === item.id;
  const error = failed?.id === item.id ? failed.message : null;
  const [pending, startTransition] = useTransition();
  const conditionId = useId();
  const variantId = useId();
  const rowId = useId();
  const variants = availableVariants(card);
  const { lang, tcgdexId } = splitId(card.id);
  const select = "h-10 w-full rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none disabled:opacity-60";
  const button = "rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-40";

  // Arrow keys leaf through the row, except while choosing from a list.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey) return;
      const id = e.key === "ArrowLeft" ? previous : e.key === "ArrowRight" ? next : null;
      if (!id) return;
      e.preventDefault();
      onStep(id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previous, next, onStep]);

  /** Takes the card out and goes on to the next one. */
  function takeOut() {
    const id = item.id;
    const then = next ?? previous;
    if (then) onStep(then);
    run(() => removeBoxItem(id), then ? undefined : onClose, then ?? id);
  }

  function run(action: () => Promise<BoxResult>, after?: () => void, showOn = item.id) {
    setFailed(null);
    startTransition(async () => {
      let result: BoxResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "That didn't work. Check your connection and try again." };
      }
      if (!result.ok) setFailed({ id: showOn, message: result.error });
      else after?.();
    });
  }

  return (
    <Modal title={card.display_name} onClose={onClose} wide>
      <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,300px)_1fr]">
        <div className="mx-auto w-full max-w-[300px] space-y-3 py-2">
          <HoloCard
            key={item.id}
            imageUrl={card.image_url}
            imageSource={card.image_source}
            hdUrl={card.image_hd_url}
            alt={card.display_name}
            foil={card.image_url ? foilFor(card, item.variant) : "none"}
            sizes="300px"
            loading="eager"
            lockTouch
          />
          <div className="flex justify-between gap-2">
            <button type="button" disabled={!previous} onClick={() => previous && onStep(previous)} className={button}>
              ← In front
            </button>
            <button type="button" disabled={!next} onClick={() => next && onStep(next)} className={button}>
              Behind →
            </button>
          </div>
        </div>
        <div className="space-y-5">
          <p className="text-sm text-muted">{[card.set_name, card.rarity].filter(Boolean).join(" · ")}</p>
          <PocketPrice
            cardmarketId={card.cardmarket_id ?? null}
            price={price}
            variant={parseVariant(item.variant) ?? "normal"}
            condition={parseCondition(item.condition) ?? "NM"}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor={conditionId} className="block text-xs text-muted">
                Condition
              </label>
              <select
                id={conditionId}
                value={item.condition}
                disabled={pending}
                onChange={(e) => run(() => updateCard(item.id, { condition: e.target.value, variant: item.variant }))}
                className={select}
              >
                {CONDITIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.label}
                  </option>
                ))}
              </select>
            </div>
            {variants.length > 1 && (
              <div className="space-y-1">
                <label htmlFor={variantId} className="block text-xs text-muted">
                  Version
                </label>
                <select
                  id={variantId}
                  value={item.variant}
                  disabled={pending}
                  onChange={(e) => run(() => updateCard(item.id, { condition: item.condition, variant: e.target.value }))}
                  className={select}
                >
                  {variants.map((v) => (
                    <option key={v} value={v}>
                      {variantLabel(v)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {rowCount > 1 && (
              <div className="space-y-1">
                <label htmlFor={rowId} className="block text-xs text-muted">
                  Row
                </label>
                <select id={rowId} value={item.row} disabled={pending} onChange={(e) => run(() => onMove(item.id, Number(e.target.value), null))} className={select}>
                  {Array.from({ length: rowCount }, (_, i) => (
                    <option key={i} value={i}>
                      {i === item.row ? `Row ${i + 1}` : `Move to the back of row ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3 border-t border-border pt-4">
            <Link href={`/cards/${lang}/${encodeURIComponent(tcgdexId)}`} className={button}>
              Card details
            </Link>
            {confirming ? (
              <span className="flex items-center gap-2 text-sm">
                Take it out?
                <button
                  type="button"
                  disabled={pending}
                  onClick={takeOut}
                  className="rounded-lg bg-danger/15 px-3 py-2 font-medium text-danger hover:bg-danger/25 disabled:opacity-60"
                >
                  Yes, take it out
                </button>
                <button type="button" onClick={() => setConfirming(null)} className="px-2 py-2 text-muted hover:text-foreground">
                  No
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirming(item.id)} className="rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10">
                Take out of the box
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
