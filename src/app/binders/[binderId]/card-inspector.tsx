"use client";

import Link from "next/link";
import { HoloCard } from "@/components/cards/holo-card";
import { Modal } from "@/components/ui/modal";
import { conditionLabel, variantLabel } from "@/lib/binders/model";
import type { FilledSlot } from "@/lib/binders/queries";
import { foilFor } from "@/lib/cards/foil";
import { splitId } from "@/lib/catalogue/constants";

interface CardInspectorProps {
  filled: FilledSlot;
  onEdit: () => void;
  onClose: () => void;
}

/** A card from a pocket, large and tiltable with its foil, plus its details. */
export function CardInspector({ filled, onEdit, onClose }: CardInspectorProps) {
  const { card } = filled;
  const foil = card.image_url ? foilFor(card, filled.variant) : "none";
  const { lang, tcgdexId } = splitId(card.id);

  const details: [string, string | null][] = [
    ["Set", card.set_name],
    ["Rarity", card.rarity],
    ["Condition", `${filled.condition} · ${conditionLabel(filled.condition)}`],
    ["Variant", variantLabel(filled.variant)],
    ["Pocket", `Page ${filled.page + 1}, pocket ${filled.slot + 1}`],
  ];

  return (
    <Modal title={card.display_name} onClose={onClose} wide>
      <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,300px)_1fr]">
        <div className="mx-auto w-full max-w-[300px] py-2">
          <HoloCard
            imageUrl={card.image_url}
            imageSource={card.image_source}
            alt={card.display_name}
            foil={foil}
            sizes="300px"
            loading="eager"
            lockTouch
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
          <p className="text-xs text-muted">
            {foil === "none" ? "Move your mouse or finger over the card to tilt it." : "Move your mouse or finger over the card to tilt it and catch the foil."}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              Edit pocket
            </button>
            <Link href={`/cards/${lang}/${encodeURIComponent(tcgdexId)}`} className="rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-surface-2">
              Card details
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}
