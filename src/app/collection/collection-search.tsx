"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Finder, FinderHit, hitClass } from "@/components/search/finder";
import { conditionLabel, variantLabel } from "@/lib/binders/model";
import type { CollectionHit } from "@/lib/collection/model";

/** Finds a card in one's binders and boxes; picking it opens the place at the card. */
export function CollectionSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; hits: CollectionHit[] | null }>({ query: "", hits: [] });
  const q = query.trim();

  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/collection/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const body: { hits: CollectionHit[] } = await res.json();
        setFound({ query: q, hits: body.hits });
      } catch {
        if (!controller.signal.aborted) setFound({ query: q, hits: null });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const fresh = found.query === q;
  const hits = fresh ? (found.hits ?? []) : [];
  const status = !fresh ? "Searching…" : found.hits === null ? "Search failed. Check your connection and try again." : hits.length === 0 ? `You don't have a card called “${q}” yet.` : null;

  return (
    <div className="max-w-xl">
      <Finder
        label="Search your collection"
        placeholder="Find a card in your collection"
        query={query}
        onQuery={setQuery}
        onEnter={hits.length > 0 ? () => router.push(hits[0].href) : undefined}
        status={status}
      >
        {hits.map((h) => (
          <li key={h.key}>
            <Link href={h.href} data-hit="" prefetch={false} className={hitClass}>
              <FinderHit
                imageUrl={h.imageUrl}
                imageSource={h.imageSource}
                name={h.name}
                detail={[conditionLabel(h.condition), h.variant !== "normal" && variantLabel(h.variant)].filter(Boolean).join(" · ")}
                where={`${h.placeName} · ${h.spot}`}
              />
            </Link>
          </li>
        ))}
      </Finder>
    </div>
  );
}
