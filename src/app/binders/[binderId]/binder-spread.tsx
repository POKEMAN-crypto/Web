"use client";

import { useCallback, useState } from "react";
import { CardImage } from "@/components/cards/card-image";
import { conditionLabel, variantLabel } from "@/lib/binders/model";
import type { FilledSlot } from "@/lib/binders/queries";
import { SlotEditor, type PocketRef } from "./slot-editor";

interface BinderSpreadProps {
  binderId: string;
  pockets: number;
  pages: number[];
  slots: FilledSlot[];
}

/** One open spread of the binder: up to two pages of clickable pockets. */
export function BinderSpread({ binderId, pockets, pages, slots }: BinderSpreadProps) {
  const [active, setActive] = useState<PocketRef | null>(null);
  const close = useCallback(() => setActive(null), []);

  const bySlot = new Map(slots.map((s) => [`${s.page}:${s.slot}`, s]));
  const activeFilled = active ? (bySlot.get(`${active.page}:${active.slot}`) ?? null) : null;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-0">
        {pages.map((page, i) => (
          <section
            key={page}
            aria-label={`Page ${page + 1}`}
            className={`rounded-2xl border border-border bg-gradient-to-b from-surface-2 to-surface p-3 shadow-inner sm:p-4 ${
              pages.length === 2 ? (i === 0 ? "lg:rounded-r-none lg:border-r-0" : "lg:rounded-l-none") : ""
            }`}
          >
            <ol className={`grid gap-2 sm:gap-3 ${pockets === 12 ? "grid-cols-4" : "grid-cols-3"}`}>
              {Array.from({ length: pockets }, (_, slot) => {
                const filled = bySlot.get(`${page}:${slot}`) ?? null;
                return (
                  <li key={slot}>
                    <Pocket page={page} slot={slot} filled={filled} onOpen={() => setActive({ page, slot })} />
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-center text-xs text-muted">Page {page + 1}</p>
          </section>
        ))}
      </div>

      {active && (
        <SlotEditor
          key={`${active.page}:${active.slot}`}
          binderId={binderId}
          pocket={active}
          filled={activeFilled}
          onClose={close}
        />
      )}
    </>
  );
}

function Pocket({ page, slot, filled, onOpen }: { page: number; slot: number; filled: FilledSlot | null; onOpen: () => void }) {
  const where = `Page ${page + 1}, pocket ${slot + 1}`;

  if (!filled) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${where}: empty. Add a card`}
        className="group flex aspect-[63/88] w-full items-center justify-center rounded-[4.5%/3.2%] border border-dashed border-white/15 bg-white/[0.03] text-muted transition-colors hover:border-accent/60 hover:bg-white/[0.06] hover:text-accent"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-6 w-6 opacity-60 group-hover:opacity-100">
          <path fill="currentColor" d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
        </svg>
      </button>
    );
  }

  const variant = filled.variant !== "normal" ? variantLabel(filled.variant) : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${where}: ${filled.card.display_name}, ${conditionLabel(filled.condition)}${variant ? `, ${variant}` : ""}. Edit`}
      className="group relative block w-full rounded-[4.5%/3.2%] transition-transform hover:-translate-y-0.5"
    >
      <CardImage imageUrl={filled.card.image_url} imageSource={filled.card.image_source} alt="" quality="low" sizes="(min-width: 1024px) 12vw, 30vw" className="shadow-md shadow-black/50" />
      <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
        {filled.condition}
      </span>
      {variant && (
        <span className="absolute bottom-1 right-1 max-w-[70%] truncate rounded bg-gradient-to-r from-pink-300 via-sky-300 to-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-900">
          {variant}
        </span>
      )}
    </button>
  );
}
