import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { coverSwatch, pagesOfSpread, parseBinderId, spreadCount, spreadForPage } from "@/lib/binders/model";
import { getMyBinder, getSlotsForPages } from "@/lib/binders/queries";
import { BinderSettings } from "./binder-settings";
import { BinderSpread } from "./binder-spread";

type Props = PageProps<"/binders/[binderId]">;

export const metadata: Metadata = {
  title: "Binder",
  robots: { index: false },
};

export default function BinderPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Opening binder…</p>}>
      <BinderContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function BinderContent({ params, searchParams }: Props) {
  const binderId = parseBinderId((await params).binderId);
  if (!binderId) notFound();
  const binder = await getMyBinder(binderId);
  if (!binder) notFound();

  const requested = Number.parseInt(String((await searchParams).page ?? "1"), 10);
  const page = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), binder.page_count) : 1;
  const spread = spreadForPage(page);
  const totalSpreads = spreadCount(binder.page_count);
  const pages = pagesOfSpread(spread, binder.page_count);
  const slots = await getSlotsForPages(binder.id, pages);

  const pageHref = (s: number) => `/binders/${binder.id}?page=${(s - 1) * 2 + 1}`;
  const pageLabel = pages.length === 2 ? `Pages ${pages[0] + 1}–${pages[1] + 1}` : `Page ${pages[0] + 1}`;

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/binders" className="hover:text-foreground">
          My binders
        </Link>
      </nav>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-10 w-8 shrink-0 rounded-r-md rounded-l-sm shadow" style={{ background: coverSwatch(binder.cover_color) }} />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{binder.name}</h1>
            <p className="text-sm text-muted">
              {binder.card_count} / {binder.page_count * binder.pockets} cards · {binder.pockets}-pocket · {binder.page_count} pages
            </p>
          </div>
        </div>
        <BinderSettings
          binderId={binder.id}
          name={binder.name}
          coverColor={binder.cover_color}
          pageCount={binder.page_count}
          cardCount={binder.card_count}
        />
      </header>

      <SpreadNav label={pageLabel} prev={spread > 1 ? pageHref(spread - 1) : null} next={spread < totalSpreads ? pageHref(spread + 1) : null} />

      <BinderSpread key={spread} binderId={binder.id} pockets={binder.pockets} pages={pages} slots={slots} />

      <SpreadNav label={pageLabel} prev={spread > 1 ? pageHref(spread - 1) : null} next={spread < totalSpreads ? pageHref(spread + 1) : null} />
    </div>
  );
}

function SpreadNav({ label, prev, next }: { label: string; prev: string | null; next: string | null }) {
  const button = "rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-surface-2";
  const disabled = "rounded-lg border border-border/50 px-4 py-2 text-sm text-muted/50";
  return (
    <nav aria-label="Binder pages" className="flex items-center justify-between gap-3">
      {prev ? (
        <Link href={prev} scroll={false} className={button} aria-label="Previous pages">
          ← Prev
        </Link>
      ) : (
        <span aria-hidden="true" className={disabled}>
          ← Prev
        </span>
      )}
      <span className="text-sm text-muted">{label}</span>
      {next ? (
        <Link href={next} scroll={false} className={button} aria-label="Next pages">
          Next →
        </Link>
      ) : (
        <span aria-hidden="true" className={disabled}>
          Next →
        </span>
      )}
    </nav>
  );
}
