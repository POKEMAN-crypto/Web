import Link from "next/link";
import { splitId } from "@/lib/catalogue/constants";
import { AddToBinder } from "./add-to-binder";
import { CardImage } from "./card-image";

export interface CardGridItem {
  id: string;
  display_name: string;
  name: string;
  set_name: string;
  rarity: string | null;
  image_url: string | null;
  image_source: string;
  has_holo: boolean;
}

// Enough tiles to fill the first row on the widest layout, so they load without waiting to scroll.
const EAGER_TILES = 6;

const GRID_SIZES = "(min-width: 1280px) 16vw, (min-width: 1024px) 20vw, (min-width: 640px) 30vw, 46vw";

export function CardGrid({ cards }: { cards: CardGridItem[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5 xl:grid-cols-6">
      {cards.map((card, i) => (
        <li key={card.id} className="relative">
          <CardTile card={card} eager={i < EAGER_TILES} />
          {/* Over the picture, at its bottom right corner. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[63/88]">
            <AddToBinder cardId={card.id} cardName={card.display_name} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function CardTile({ card, eager }: { card: CardGridItem; eager: boolean }) {
  const { lang, tcgdexId } = splitId(card.id);
  return (
    <Link
      href={`/cards/${lang}/${encodeURIComponent(tcgdexId)}`}
      className="group block rounded-lg outline-offset-4"
    >
      <div className="relative transition-transform duration-200 group-hover:-translate-y-1">
        <CardImage
          imageUrl={card.image_url}
          imageSource={card.image_source}
          alt={card.display_name}
          quality="low"
          loading={eager ? "eager" : "lazy"}
          sizes={GRID_SIZES}
          className="shadow-lg shadow-black/40"
        />
        {card.has_holo && <HoloBadge />}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-foreground">{card.display_name}</p>
      <p className="mt-0.5 truncate text-xs text-muted">
        {card.set_name}
        {card.rarity ? ` · ${card.rarity}` : ""}
      </p>
    </Link>
  );
}

function HoloBadge() {
  return (
    <span className="absolute right-1.5 top-1.5 rounded-full bg-gradient-to-r from-pink-300 via-sky-300 to-amber-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-900 shadow">
      Holo
    </span>
  );
}
