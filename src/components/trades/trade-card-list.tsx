import Link from "next/link";
import { CardImage } from "@/components/cards/card-image";
import { variantLabel } from "@/lib/binders/model";
import { splitId } from "@/lib/catalogue/constants";
import type { TradeCard } from "@/lib/trades/model";

/** The cards on one side of a trade, small, each linking to its card page. */
export function TradeCardList({ cards, empty }: { cards: TradeCard[]; empty: string }) {
  if (cards.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {cards.map((c, i) => {
        const { lang, tcgdexId } = splitId(c.card.id);
        return (
          <li key={`${c.card.id}-${i}`}>
            <Link href={`/cards/${lang}/${encodeURIComponent(tcgdexId)}`} className="group block rounded-md outline-offset-2">
              <CardImage imageUrl={c.card.image_url} imageSource={c.card.image_source} alt="" quality="low" sizes="120px" className="transition-transform group-hover:-translate-y-0.5" />
              <span className="mt-1 line-clamp-2 block text-xs font-medium leading-tight">{c.card.display_name}</span>
              <span className="block truncate text-[11px] text-muted">
                {c.condition} · {variantLabel(c.variant)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
