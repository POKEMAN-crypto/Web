import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { coverSwatch, parseBinderId } from "@/lib/binders/model";
import { getAllSlots, getMyBinder } from "@/lib/binders/queries";
import { BinderSettings } from "./binder-settings";
import { BinderBook } from "./binder-book";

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
  const slots = await getAllSlots(binder.id);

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

      <BinderBook
        binderId={binder.id}
        pockets={binder.pockets}
        pageCount={binder.page_count}
        coverColor={binder.cover_color}
        slots={slots}
        initialPage={page - 1}
      />
    </div>
  );
}
