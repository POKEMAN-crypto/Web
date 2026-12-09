import Link from "next/link";
import { SetLogo } from "@/components/sets/set-logo";
import { SearchBox } from "@/components/search/search-box";
import { latestSets } from "@/lib/catalogue/queries";

export default function HomePage() {
  return (
    <div className="space-y-14">
      <section className="mx-auto max-w-2xl space-y-6 pt-6 text-center sm:pt-12">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
          Every Pokémon card, <span className="text-accent">one search away</span>
        </h1>
        <p className="text-muted text-pretty sm:text-lg">
          Find any card by name, set code and number, just like on Cardmarket. Virtual binders for your collection
          are coming next.
        </p>
        <SearchBox />
      </section>
      <LatestSets />
    </div>
  );
}

async function LatestSets() {
  const sets = await latestSets("en", 8);
  if (sets.length === 0) return null;
  return (
    <section aria-labelledby="latest-sets" className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h2 id="latest-sets" className="text-lg font-semibold">
          Latest sets
        </h2>
        <Link href="/sets" className="text-sm text-muted hover:text-foreground">
          All sets →
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {sets.map((set) => (
          <li key={set.id}>
            <Link
              href={`/sets/${set.lang}/${encodeURIComponent(set.tcgdex_id)}`}
              className="flex h-full flex-col items-center gap-2 rounded-xl border border-border bg-surface p-4 text-center transition-colors hover:bg-surface-2"
            >
              <div className="flex h-14 items-center">
                <SetLogo logoUrl={set.logo_url} symbolUrl={set.symbol_url} code={set.code} name={set.name} className="max-h-full w-auto max-w-full" />
              </div>
              <span className="text-sm font-medium">{set.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
