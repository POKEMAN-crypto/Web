import type { Metadata } from "next";
import { Suspense } from "react";
import { PeopleResults, PeopleSearchForm, parsePeopleQuery } from "@/components/friends/people-search";
import { SearchTabs } from "@/components/search/search-tabs";

export const metadata: Metadata = {
  title: "Find collectors",
  robots: { index: false },
};

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Find collectors</h1>
      <SearchTabs active="people" />
      <Suspense fallback={<PeopleSearchForm action="/people" query="" />}>
        <PeopleContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeopleContent({ searchParams }: Pick<PageProps<"/people">, "searchParams">) {
  const query = parsePeopleQuery((await searchParams).q);
  return (
    <>
      <PeopleSearchForm action="/people" query={query} />
      {query ? (
        <PeopleResults query={query} />
      ) : (
        <p className="text-sm text-muted">Search by username or display name to see a collector’s public binders.</p>
      )}
    </>
  );
}
