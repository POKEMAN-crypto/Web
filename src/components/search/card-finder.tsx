"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Finder, FinderHit, hitClass } from "@/components/search/finder";
import { conditionLabel, variantLabel } from "@/lib/binders/model";
import type { CollectionHit } from "@/lib/collection/model";

interface CardFinderProps {
  /** A username: search their public binders, not one's own collection. */
  of?: string;
  label: string;
  placeholder: string;
  /** What to say when nothing's found. */
  none: (query: string) => string;
}

/** Finds a card in binders and boxes; picking it opens the place at the card. */
export function CardFinder({ of, label, placeholder, none }: CardFinderProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; hits: CollectionHit[] | null }>({ query: "", hits: [] });
  const q = query.trim();

  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q, ...(of ? { of } : {}) });
        const res = await fetch(`/api/collection/search?${params}`, { signal: controller.signal });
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
  }, [q, of]);

  const fresh = found.query === q;
  const hits = fresh ? (found.hits ?? []) : [];
  const status = !fresh ? "Searching…" : found.hits === null ? "Search failed. Check your connection and try again." : hits.length === 0 ? none(q) : null;

  return (
    <div className="max-w-xl">
      <Finder
        label={label}
        placeholder={placeholder}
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
