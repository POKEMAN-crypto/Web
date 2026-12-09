import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CardGrid } from "@/components/cards/card-grid";
import { SearchBox } from "@/components/search/search-box";
import { SearchTabs } from "@/components/search/search-tabs";
import { searchHref } from "@/lib/catalogue/search-href";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { ENABLED_LANGS, HAS_LANG_CHOICE, LANG_LABELS, parseLang, parsePage, type CardLang } from "@/lib/catalogue/constants";
import { searchCards } from "@/lib/catalogue/queries";

export const metadata: Metadata = {
  title: "Search cards",
  description: "Search every English Pokémon card by name, set code and number.",
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Search cards</h1>
      <SearchTabs active="cards" />
      <Suspense fallback={<SearchBox live />}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchContent({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.slice(0, 120) : "";
  const chosenLang = parseLang(params.lang);
  // With a single enabled language, always search just that one.
  const lang = HAS_LANG_CHOICE ? chosenLang : ENABLED_LANGS[0];
  const page = parsePage(params.page);

  const langOptions = [
    { label: "All", href: searchHref(query), active: chosenLang === null },
    ...ENABLED_LANGS.map((l) => ({ label: LANG_LABELS[l], href: searchHref(query, l), active: chosenLang === l })),
  ];

  return (
    <>
      <div className="space-y-3">
        <SearchBox defaultQuery={query} lang={chosenLang} live autoFocus={!query} />
        {HAS_LANG_CHOICE && (
          <div className="pt-4">
            <SegmentedLinks label="Card language" options={langOptions} />
          </div>
        )}
      </div>
      {query.trim() ? (
        <Suspense key={`${query}|${lang}|${page}`} fallback={<ResultsSkeleton />}>
          <Results query={query} lang={lang} page={page} />
        </Suspense>
      ) : (
        <SearchTips />
      )}
    </>
  );
}

async function Results({ query, lang, page }: { query: string; lang: CardLang | null; page: number }) {
  const { results, hasMore } = await searchCards(query, lang, page);

  if (results.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface p-6 text-center">
        <p className="font-medium">No cards match “{query}”.</p>
        <p className="mt-1 text-sm text-muted">
          Check the spelling, try fewer words, or <Link href="/sets" className="underline">browse by set</Link>.
        </p>
      </div>
    );
  }

  const base = new URLSearchParams({ q: query, ...(HAS_LANG_CHOICE && lang ? { lang } : {}) });
  const pageHref = (p: number) => `/search?${new URLSearchParams({ ...Object.fromEntries(base), page: String(p) })}`;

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

function ResultsSkeleton() {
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

function SearchTips() {
  const examples = ["Slaking RS 12", "charizard ex", "pikachu 25", "Umbreon VMAX", "MEW 151"];
  return (
    <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">
      <p className="text-foreground">Search by card name, set code, number, or any mix of them.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {examples.map((e) => (
          <li key={e}>
            <Link href={searchHref(e)} className="rounded-full border border-border px-3 py-1 hover:bg-surface-2 hover:text-foreground">
              {e}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
