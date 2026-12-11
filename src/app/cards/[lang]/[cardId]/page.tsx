import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AddToBinder } from "@/components/cards/add-to-binder";
import { HoloCard } from "@/components/cards/holo-card";
import { PricePanel } from "@/components/prices/price-panel";
import { availableVariants } from "@/lib/binders/model";
import { foilFor } from "@/lib/cards/foil";
import { LANG_LABELS, cardImageUrl, parseLang, setsIndexLabel } from "@/lib/catalogue/constants";
import { getCard } from "@/lib/catalogue/queries";
import { getPrices } from "@/lib/prices/queries";

type Props = PageProps<"/cards/[lang]/[cardId]">;

async function load(params: Props["params"]) {
  const { lang: rawLang, cardId } = await params;
  const lang = parseLang(rawLang);
  return lang ? getCard(lang, decodeURIComponent(cardId)) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: "Card not found" };
  const { card, set } = data;
  const image = cardImageUrl(card.image_url, card.image_source, "high", card.image_hd_url);
  return {
    title: card.display_name,
    description: `${card.display_name} from ${set.name}${card.rarity ? `, ${card.rarity}` : ""}.`,
    openGraph: image ? { images: [{ url: image, alt: card.display_name }] } : undefined,
  };
}

export default function CardPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">Loading card…</p>}>
      <CardContent params={params} />
    </Suspense>
  );
}

const VARIANT_LABELS = [
  ["has_normal", "Normal"],
  ["has_holo", "Holo"],
  ["has_reverse", "Reverse Holo"],
  ["has_first_edition", "1st Edition"],
] as const;

async function CardContent({ params }: Pick<Props, "params">) {
  const data = await load(params);
  if (!data) notFound();
  const { card, set } = data;
  const lang = parseLang(card.lang) ?? "en";
  const variants = VARIANT_LABELS.filter(([key]) => card[key]).map(([, label]) => label);
  const [price = null] = card.cardmarket_id === null ? [] : await getPrices([card.cardmarket_id]);

  const details: [string, ReactNode][] = [
    ["Set", <Link key="set" href={`/sets/${set.lang}/${encodeURIComponent(set.tcgdex_id)}`} className="underline-offset-2 hover:underline">{set.name}</Link>],
    ["Number", `${card.local_id}${set.card_count_official ? ` / ${set.card_count_official}` : ""}`],
    ["Rarity", card.rarity],
    ["Variants", variants.length ? variants.join(", ") : null],
    ["Category", card.category],
    ["HP", card.hp],
    ["Type", card.types?.join(", ")],
    ["Illustrator", card.illustrator],
    ["Language", LANG_LABELS[lang]],
  ];

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href={`/sets?lang=${set.lang}`} className="hover:text-foreground">
          {setsIndexLabel(lang)}
        </Link>
        <span> / </span>
        <Link href={`/sets/${set.lang}/${encodeURIComponent(set.tcgdex_id)}`} className="hover:text-foreground">
          {set.name}
        </Link>
      </nav>

      <div className="grid gap-8 md:grid-cols-[minmax(0,360px)_1fr] lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="mx-auto w-full max-w-[360px] md:max-w-none">
          <HoloCard
            imageUrl={card.image_url}
            imageSource={card.image_source}
            hdUrl={card.image_hd_url}
            alt={card.display_name}
            foil={foilFor(card)}
            loading="lcp"
            sizes="(min-width: 1024px) 420px, (min-width: 768px) 360px, 90vw"
          />
        </div>

        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{card.display_name}</h1>
            {card.rarity && <p className="mt-1 text-muted">{card.rarity}</p>}
          </div>
          <div className="max-w-xs">
            <AddToBinder cardId={card.id} cardName={card.display_name} full />
          </div>
          <dl className="divide-y divide-border rounded-xl border border-border bg-surface">
            {details
              .filter(([, value]) => value !== null && value !== undefined && value !== "")
              .map(([label, value]) => (
                <div key={label} className="flex gap-4 px-4 py-3 text-sm">
                  <dt className="w-28 shrink-0 text-muted">{label}</dt>
                  <dd className="min-w-0">{value}</dd>
                </div>
              ))}
          </dl>
          {lang === "en" && <PricePanel cardmarketId={card.cardmarket_id} cardName={card.name} price={price} variants={availableVariants(card)} />}
        </div>
      </div>
    </div>
  );
}
