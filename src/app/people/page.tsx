import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchTabs } from "@/components/search/search-tabs";
import { profileHref } from "@/lib/profiles/model";
import { searchProfiles } from "@/lib/profiles/queries";

export const metadata: Metadata = {
  title: "Find collectors",
  robots: { index: false },
};

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Find collectors</h1>
      <SearchTabs active="people" />
      <Suspense fallback={<PeopleForm query="" />}>
        <PeopleContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function PeopleForm({ query }: { query: string }) {
  return (
    <form action="/people" role="search" className="flex max-w-xl gap-2">
      <label htmlFor="people-q" className="sr-only">
        Username or name
      </label>
      <input
        id="people-q"
        name="q"
        type="search"
        defaultValue={query}
        placeholder="Username or name, e.g. @kris"
        autoCapitalize="none"
        spellCheck={false}
        className="h-12 min-w-0 flex-1 rounded-lg border border-border bg-surface px-4 text-base placeholder:text-muted focus:border-focus focus:outline-none"
      />
      <button type="submit" className="h-12 rounded-lg bg-accent px-5 font-semibold text-accent-contrast transition-opacity hover:opacity-90">
        Search
      </button>
    </form>
  );
}

async function PeopleContent({ searchParams }: Pick<PageProps<"/people">, "searchParams">) {
  const raw = (await searchParams).q;
  const query = typeof raw === "string" ? raw.slice(0, 40) : "";
  const people = query.trim() ? await searchProfiles(query) : [];

  return (
    <>
      <PeopleForm query={query} />
      {!query.trim() ? (
        <p className="text-sm text-muted">Search by username or display name to see a collector’s public binders.</p>
      ) : people.length === 0 ? (
        <p className="text-sm text-muted">No collectors match “{query}”.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={profileHref(p.username)} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-semibold uppercase"
                >
                  {p.username[0]}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.display_name ?? `@${p.username}`}</span>
                  {p.display_name && <span className="block truncate text-sm text-muted">@{p.username}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
