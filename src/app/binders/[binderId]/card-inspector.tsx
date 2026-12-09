"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { HoloCard } from "@/components/cards/holo-card";
import { PocketPrice } from "@/components/prices/price-panel";
import { Modal } from "@/components/ui/modal";
import { conditionLabel, parseCondition, parseVariant, sleeveLabel, variantLabel } from "@/lib/binders/model";
import type { FilledSlot } from "@/lib/binders/queries";
import { foilFor } from "@/lib/cards/foil";
import { splitId } from "@/lib/catalogue/constants";
import type { CardPrice } from "@/lib/prices/model";
import type { PocketRef } from "./slot-editor";

interface EditControls {
  pageCount: number;
  pockets: number;
  /** Moves the card (swapping with any card already there). The no-drag way to move. Left out in Master Set binders. */
  onMove?: (to: PocketRef) => void;
  onEdit: () => void;
}

interface CardInspectorProps {
  filled: FilledSlot;
  /** Cardmarket prices for the card, if it has any. */
  price?: CardPrice | null;
  /** Owner controls; left out when viewing someone else's binder. */
  edit?: EditControls;
  /** Someone else's card: a link to offer them a trade for it. */
  tradeHref?: string;
  onClose: () => void;
}

/** A card from a pocket, large and tiltable with its foil, plus its details. */
export function CardInspector({ filled, price = null, edit, tradeHref, onClose }: CardInspectorProps) {
  const { card } = filled;
  const foil = card.image_url ? foilFor(card, filled.variant) : "none";
  const { lang, tcgdexId } = splitId(card.id);

  const details: [string, string | null][] = [
    ["Set", card.set_name],
    ["Rarity", card.rarity],
    ["Condition", `${filled.condition} · ${conditionLabel(filled.condition)}`],
    ["Variant", variantLabel(filled.variant)],
    ["Sleeve", filled.sleeve === "clear" ? "Clear" : sleeveLabel(filled.sleeve)],
    ["Pocket", `Page ${filled.page + 1}, pocket ${filled.slot + 1}`],
  ];

  return (
    <Modal title={card.display_name} onClose={onClose} wide>
      <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,300px)_1fr]">
        <div className="mx-auto w-full max-w-[300px] py-2">
          <HoloCard
            imageUrl={card.image_url}
            imageSource={card.image_source}
            hdUrl={card.image_hd_url}
            alt={card.display_name}
            foil={foil}
            sizes="300px"
            loading="eager"
            lockTouch
            sleeve={filled.sleeve}
          />
        </div>
        <div className="space-y-5">
          <dl className="divide-y divide-border rounded-xl border border-border text-sm">
            {details
              .filter((d): d is [string, string] => Boolean(d[1]))
              .map(([term, value]) => (
                <div key={term} className="flex justify-between gap-4 px-4 py-2.5">
                  <dt className="text-muted">{term}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
          </dl>
          <PocketPrice
            cardmarketId={card.cardmarket_id ?? null}
            price={price}
            variant={parseVariant(filled.variant) ?? "normal"}
            condition={parseCondition(filled.condition) ?? "NM"}
          />
          <p className="text-xs text-muted">
            {foil === "none" ? "Move your mouse or finger over the card to tilt it." : "Move your mouse or finger over the card to tilt it and catch the foil."}
          </p>
          {edit?.onMove && <MoveForm filled={filled} pageCount={edit.pageCount} pockets={edit.pockets} onMove={edit.onMove} />}
          <div className="flex flex-wrap gap-3">
            {edit && (
              <button
                type="button"
                onClick={edit.onEdit}
                className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                Edit pocket
              </button>
            )}
            {tradeHref && (
              <Link
                href={tradeHref}
                className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                Ask for this card in a trade
              </Link>
            )}
            <Link href={`/cards/${lang}/${encodeURIComponent(tcgdexId)}`} className="rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-surface-2">
              Card details
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function MoveForm({ filled, pageCount, pockets, onMove }: { filled: FilledSlot; pageCount: number; pockets: number; onMove: (to: PocketRef) => void }) {
  const [page, setPage] = useState(filled.page);
  const [slot, setSlot] = useState(filled.slot);
  const pageId = useId();
  const slotId = useId();
  const unchanged = page === filled.page && slot === filled.slot;
  const select = "h-10 rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none";

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!unchanged) onMove({ page, slot });
      }}
    >
      <div className="space-y-1">
        <label htmlFor={pageId} className="block text-xs text-muted">
          Move to page
        </label>
        <select id={pageId} value={page} onChange={(e) => setPage(Number(e.target.value))} className={select}>
          {Array.from({ length: pageCount }, (_, i) => (
            <option key={i} value={i}>
              {i + 1}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={slotId} className="block text-xs text-muted">
          Pocket
        </label>
        <select id={slotId} value={slot} onChange={(e) => setSlot(Number(e.target.value))} className={select}>
          {Array.from({ length: pockets }, (_, i) => (
            <option key={i} value={i}>
              {i + 1}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" disabled={unchanged} className="h-10 rounded-lg border border-border px-3 text-sm hover:bg-surface-2 disabled:opacity-40">
        Move
      </button>
      <p className="w-full text-xs text-muted">If that pocket has a card, the two swap places. You can also hold a card in the binder and drag it.</p>
    </form>
  );
}
