import Link from "next/link";
import { CardGrid } from "@/components/cards/card-grid";
import { HAS_LANG_CHOICE, type CardLang } from "@/lib/catalogue/constants";
import { searchCards } from "@/lib/catalogue/queries";

/** Cards matching a search. */
export async function CardResults({ query, lang, page }: { query: string; lang: CardLang | null; page: number }) {
  const { results, hasMore } = await searchCards(query, lang, page);

  if (results.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface p-6 text-center">
        <p className="font-medium">No cards match “{query}”.</p>
        <p className="mt-1 text-sm text-muted">
          Check the spelling, or try fewer words.
        </p>
      </div>
    );
  }

  const base = new URLSearchParams({ q: query, ...(HAS_LANG_CHOICE && lang ? { lang } : {}) });
  const pageHref = (p: number) => `/sets?${new URLSearchParams({ ...Object.fromEntries(base), page: String(p) })}`;

  return (
    <section aria-labelledby="results-heading" className="space-y-5">
      <h2 id="results-heading" className="text-sm text-muted">
        {page > 1 ? `Page ${page} · ` : ""}
        {results.length}
        {hasMore ? "+" : ""} {results.length === 1 ? "card" : "cards"} for “{query}”
      </h2>
      <CardGrid cards={results} />
      {(page > 1 || hasMore) && (
        <nav aria-label="Result pages" className="flex justify-center gap-3 pt-2">
          {page > 1 && (
            <Link href={pageHref(page - 1)} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-2">
              ← Previous
            </Link>
          )}
          {hasMore && (
            <Link href={pageHref(page + 1)} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-2">
              Next →
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}

export function CardResultsSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i}>
          <div className="aspect-[63/88] w-full animate-pulse rounded-[4.5%/3.2%] bg-surface-2" />
          <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}
