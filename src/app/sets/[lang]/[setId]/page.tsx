import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardGrid } from "@/components/cards/card-grid";
import { MasterSetPanel } from "@/components/sets/master-set-panel";
import { SetLogo } from "@/components/sets/set-logo";
import { availableVariants } from "@/lib/binders/model";
import { parseLang, setAssetUrl, setsIndexLabel } from "@/lib/catalogue/constants";
import { getSetWithCards } from "@/lib/catalogue/queries";

type Props = PageProps<"/sets/[lang]/[setId]">;

async function load(params: Props["params"]) {
  const { lang: rawLang, setId } = await params;
  const lang = parseLang(rawLang);
  return lang ? getSetWithCards(lang, decodeURIComponent(setId)) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: "Set not found" };
  const { set } = data;
  return {
    title: set.code ? `${set.name} (${set.code})` : set.name,
    description: `All ${set.card_count_total ?? ""} cards in ${set.name}, with set numbers and rarities.`,
  };
}

export default function SetPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Loading set…</p>}>
      <SetContent params={params} />
    </Suspense>
  );
}

async function SetContent({ params }: Pick<Props, "params">) {
  const data = await load(params);
  if (!data) notFound();
  const { set, cards } = data;
  const symbol = setAssetUrl(set.symbol_url);
  const versions = cards.reduce((n, c) => n + availableVariants(c).length, 0);
  const setPath = `/sets/${set.lang}/${encodeURIComponent(set.tcgdex_id)}`;

  return (
    <div className="space-y-8">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href={`/sets?lang=${set.lang}`} className="hover:text-foreground">
          {setsIndexLabel(parseLang(set.lang) ?? "en")}
        </Link>
        {set.series_name && <span> / {set.series_name}</span>}
      </nav>

      <header className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex h-20 w-full items-center justify-center sm:h-24 sm:w-64 sm:shrink-0">
          <SetLogo logoUrl={set.logo_url} symbolUrl={set.symbol_url} code={set.code} name={set.name} loading="lcp" className="max-h-full w-auto max-w-full" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            {symbol && <Image src={symbol} alt="" width={28} height={28} unoptimized className="h-7 w-7 object-contain" />}
            {set.name}
          </h1>
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
            {set.code && (
              <div className="flex gap-1.5">
                <dt>Code</dt>
                <dd className="font-mono text-foreground">{set.code}</dd>
              </div>
            )}
            {set.release_date && (
              <div className="flex gap-1.5">
                <dt>Released</dt>
                <dd className="text-foreground">
                  <time dateTime={set.release_date}>{formatDate(set.release_date)}</time>
                </dd>
              </div>
            )}
            <div className="flex gap-1.5">
              <dt>Cards</dt>
              <dd className="text-foreground">
                {set.card_count_official ?? cards.length}
                {set.card_count_total && set.card_count_official && set.card_count_total > set.card_count_official
                  ? ` + ${set.card_count_total - set.card_count_official} secret`
                  : ""}
              </dd>
            </div>
          </dl>
        </div>
        {cards.length > 0 && (
          <Suspense fallback={<div className="h-11 w-full rounded-lg bg-surface-2 sm:w-64" />}>
            <MasterSetPanel setId={set.id} setPath={setPath} versions={versions} />
          </Suspense>
        )}
      </header>

      {cards.length > 0 ? (
        <CardGrid cards={cards} />
      ) : (
        <p className="text-muted">No cards imported for this set yet.</p>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
