"use client";

import { useMemo, useState } from "react";
import { Finder, FinderHit, hitClass } from "@/components/search/finder";
import { conditionLabel, variantLabel } from "@/lib/binders/model";
import type { FilledSlot, TargetSlot } from "@/lib/binders/queries";
import { plain, searchWords } from "@/lib/collection/model";
import type { PocketRef } from "./slot-editor";

const MOST = 40;

/** Finds a card in the open binder; picking it turns to its page. */
export function BinderSearch({ slots, missing, onPick }: { slots: FilledSlot[]; missing: TargetSlot[]; onPick: (pocket: PocketRef) => void }) {
  const [query, setQuery] = useState("");

  const all = useMemo(
    () =>
      [...slots.map((s) => ({ ...s, has: true })), ...missing.map((t) => ({ ...t, condition: "", has: false }))]
        .map((s) => ({ ...s, text: plain(`${s.card.display_name} ${s.card.name} ${s.card.set_name ?? ""}`) }))
        .sort((a, b) => Number(b.has) - Number(a.has) || a.page - b.page || a.slot - b.slot),
    [slots, missing],
  );
  const hits = useMemo(() => {
    const words = searchWords(query);
    return words.length === 0 ? [] : all.filter((s) => words.every((w) => s.text.includes(w))).slice(0, MOST);
  }, [all, query]);

  function pick(pocket: PocketRef) {
    setQuery("");
    onPick(pocket);
  }

  return (
    <div className="mx-auto mb-5 max-w-md">
      <Finder
        label="Search this binder"
        placeholder="Find a card in this binder"
        query={query}
        onQuery={setQuery}
        onEnter={hits.length > 0 ? () => pick(hits[0]) : undefined}
        status={all.length === 0 ? "There are no cards in this binder yet." : hits.length === 0 ? `No card called “${query.trim()}” in this binder.` : null}
      >
        {hits.map((s) => (
          <li key={`${s.page}:${s.slot}`}>
            <button type="button" data-hit="" onClick={() => pick({ page: s.page, slot: s.slot })} className={hitClass}>
              <FinderHit
                imageUrl={s.card.image_url}
                imageSource={s.card.image_source}
                name={s.card.display_name}
                detail={[s.has ? conditionLabel(s.condition) : "Not collected yet", s.variant !== "normal" && variantLabel(s.variant)].filter(Boolean).join(" · ")}
                where={`Page ${s.page + 1}`}
              />
            </button>
          </li>
        ))}
      </Finder>
    </div>
  );
}
