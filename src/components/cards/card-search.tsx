"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { SlotCard } from "@/lib/binders/queries";
import { CardImage } from "./card-image";

// Card picker search: live results from /api/cards/search.

type FoundCard = SlotCard & { set_name: string };
type SearchResponse = { results: FoundCard[]; hasMore: boolean };

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; query: string; results: FoundCard[]; page: number; hasMore: boolean; loadingMore: boolean; moreFailed: boolean }
  | { status: "error" };

async function fetchCards(query: string, page: number, signal: AbortSignal): Promise<SearchResponse> {
  const res = await fetch(`/api/cards/search?q=${encodeURIComponent(query)}&page=${page}`, { signal });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

interface CardSearchProps {
  onPick: (card: SlotCard) => void;
  /** When several can be picked: the picked ones, and whether that's the most allowed. */
  selected?: { ids: ReadonlySet<string>; full: boolean };
  hint?: string;
}

/** A search box with the matching cards under it; clicking one picks it. */
export function CardSearch({ onPick, selected, hint }: CardSearchProps) {
  const [query, setQuery] = useState("");
  const [lastSearch, setSearch] = useState<SearchState>({ status: "idle" });
  const moreRequest = useRef<AbortController | null>(null);
  const inputId = useId();
  // An empty box shows nothing, whatever the last search returned.
  const search: SearchState = query.trim() ? lastSearch : { status: "idle" };

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    // Debounce typing; abort the previous request (and any "show more") so a
    // slow, stale response can't overwrite newer results.
    moreRequest.current?.abort();
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearch({ status: "loading" });
      try {
        const body = await fetchCards(q, 1, controller.signal);
        setSearch({ status: "done", query: q, results: body.results, page: 1, hasMore: body.hasMore, loadingMore: false, moreFailed: false });
      } catch (err) {
        if (!controller.signal.aborted) setSearch({ status: "error" });
        if (!isAbort(err)) console.error(err);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function showMore() {
    if (search.status !== "done" || search.loadingMore || !search.hasMore) return;
    const current = search;
    const controller = new AbortController();
    moreRequest.current = controller;
    setSearch({ ...current, loadingMore: true, moreFailed: false });
    try {
      const body = await fetchCards(current.query, current.page + 1, controller.signal);
      const seen = new Set(current.results.map((c) => c.id));
      setSearch({
        ...current,
        results: [...current.results, ...body.results.filter((c) => !seen.has(c.id))],
        page: current.page + 1,
        hasMore: body.hasMore,
        loadingMore: false,
      });
    } catch (err) {
      if (!controller.signal.aborted) setSearch({ ...current, loadingMore: false, moreFailed: true });
      if (!isAbort(err)) console.error(err);
    }
  }

  return (
    <>
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-sm font-medium">
          Find the card
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='e.g. "Slaking RS 12" or "charizard ex"'
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          autoFocus
          className="h-12 w-full rounded-lg border border-border bg-background px-4 text-base focus:border-focus focus:outline-none"
        />
      </div>

      {hint && <p className="text-xs text-muted">{hint}</p>}

      <div role="status" aria-live="polite" className="text-sm text-muted">
        {search.status === "loading" && "Searching…"}
        {search.status === "error" && <span className="text-danger">Search failed. Check your connection and try again.</span>}
        {search.status === "done" &&
          (search.results.length
            ? `${search.results.length}${search.hasMore ? "+" : ""} cards found`
            : `No cards match “${query.trim()}”.`)}
      </div>

      {search.status === "done" && search.results.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {search.results.map((card) => {
            const picked = selected?.ids.has(card.id) ?? false;
            return (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onPick(card)}
                  aria-pressed={selected ? picked : undefined}
                  disabled={selected?.full && !picked}
                  className={`group relative block w-full rounded-md text-left outline-offset-2 disabled:opacity-50 ${picked ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""}`}
                >
                  <CardImage imageUrl={card.image_url} imageSource={card.image_source} alt="" quality="low" sizes="140px" className="transition-transform group-hover:-translate-y-0.5" />
                  {picked && (
                    <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-contrast shadow">
                      ✓
                    </span>
                  )}
                  <span className="mt-1 line-clamp-2 block text-xs font-medium leading-tight">{card.display_name}</span>
                  <span className="block truncate text-[11px] text-muted">{card.set_name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {search.status === "done" && search.hasMore && (
        <div className="flex flex-col items-center gap-2">
          {search.moreFailed && (
            <p role="alert" className="text-sm text-danger">
              Couldn’t load more cards. Try again.
            </p>
          )}
          <button
            type="button"
            onClick={showMore}
            disabled={search.loadingMore}
            className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-2 disabled:opacity-60"
          >
            {search.loadingMore ? "Loading…" : "Show more"}
          </button>
        </div>
      )}
    </>
  );
}
