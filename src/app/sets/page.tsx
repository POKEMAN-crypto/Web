import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CardResults, CardResultsSkeleton } from "@/components/search/card-results";
import { SearchBox } from "@/components/search/search-box";
import { SetLogo } from "@/components/sets/set-logo";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { ENABLED_LANGS, HAS_LANG_CHOICE, LANG_LABELS, parseLang, parsePage, type CardLang } from "@/lib/catalogue/constants";
import { listSets, type CardSet } from "@/lib/catalogue/queries";

export const metadata: Metadata = {
  title: "Sets",
  description: "Every English Pokémon TCG set, grouped by series. Search every card by name, set code and number.",
};

export default function SetsPage({ searchParams }: PageProps<"/sets">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sets</h1>
      <Suspense fallback={<SearchBox live />}>
        <SetsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SetsContent({ searchParams }: Pick<PageProps<"/sets">, "searchParams">) {
  const params = await searchParams;
  const lang = parseLang(params.lang) ?? ENABLED_LANGS[0];
  const query = typeof params.q === "string" ? params.q.slice(0, 120) : "";
  const page = parsePage(params.page);
  return (
    <>
      <div className="pb-2">
        <SearchBox defaultQuery={query} lang={HAS_LANG_CHOICE ? lang : null} live />
      </div>
      {HAS_LANG_CHOICE && (
        <SegmentedLinks
          label="Card language"
          options={ENABLED_LANGS.map((l) => ({ label: LANG_LABELS[l], href: `/sets?lang=${l}`, active: l === lang }))}
        />
      )}
      {query.trim() ? (
        <Suspense key={`${query}|${lang}|${page}`} fallback={<CardResultsSkeleton />}>
          {page === 1 && <MatchingSets query={query} lang={lang} />}
          <CardResults query={query} lang={lang} page={page} />
        </Suspense>
      ) : (
        <SetList lang={lang} />
      )}
    </>
  );
}

async function SetList({ lang }: { lang: CardLang }) {
  const sets = await listSets(lang);
  if (sets.length === 0) return <p className="text-muted">No sets imported yet.</p>;

  // Group by series, keeping the newest series first (sets arrive newest first).
  const groups = new Map<string, CardSet[]>();
  for (const set of sets) {
    const key = set.series_name ?? "Other";
    groups.set(key, [...(groups.get(key) ?? []), set]);
  }

  return (
    <div className="space-y-10">
      {[...groups].map(([series, seriesSets]) => (
        <section key={series} aria-labelledby={`series-${seriesSets[0].id}`}>
          <h2 id={`series-${seriesSets[0].id}`} className="mb-4 text-lg font-semibold">
            {series} <span className="text-sm font-normal text-muted">· {seriesSets.length} sets</span>
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {seriesSets.map((set) => (
              <li key={set.id}>
                <SetTile set={set} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Sets whose name or code is searched for, above the cards. */
async function MatchingSets({ query, lang }: { query: string; lang: CardLang }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const sets = (await listSets(lang)).filter((set) => {
    const text = `${set.name} ${set.code ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  if (sets.length === 0) return null;
  return (
    <section aria-label="Sets" className="pb-2">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {sets.slice(0, 5).map((set) => (
          <li key={set.id}>
            <SetTile set={set} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SetTile({ set }: { set: CardSet }) {
  return (
    <Link
      href={`/sets/${set.lang}/${encodeURIComponent(set.tcgdex_id)}`}
      className="flex h-full flex-col rounded-xl border border-border bg-surface p-3 transition-colors hover:border-muted hover:bg-surface-2"
    >
      <div className="flex h-16 items-center justify-center sm:h-20">
        <SetLogo logoUrl={set.logo_url} symbolUrl={set.symbol_url} code={set.code} name={set.name} className="max-h-full w-auto max-w-full" />
      </div>
      <p className="mt-3 text-sm font-medium leading-snug">{set.name}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
        {set.code && <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-foreground">{set.code}</span>}
        {set.release_date && <span>{set.release_date.slice(0, 4)}</span>}
        {set.card_count_total != null && <span>{set.card_count_total} cards</span>}
      </p>
    </Link>
  );
}
