import Link from "next/link";
import { BinderCover } from "./binder-cover";

interface BinderTileProps {
  href: string;
  name: string;
  coverColor: string;
  cardCount: number;
  capacity: number;
  pockets: number;
  /** Extra line under the counts, e.g. "by @kris". */
  byline?: string;
  isPublic?: boolean;
}

/** A closed binder in a grid, linking to it. */
export function BinderTile({ href, name, coverColor, cardCount, capacity, pockets, byline, isPublic }: BinderTileProps) {
  return (
    <Link href={href} className="group block rounded-lg outline-offset-4">
      <div className="relative transition-transform duration-200 group-hover:-translate-y-1">
        <BinderCover color={coverColor} />
        {isPublic && (
          <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            Public
          </span>
        )}
      </div>
      <p className="mt-2 truncate text-sm font-medium">{name}</p>
      <p className="text-xs text-muted">
        {cardCount} / {capacity} cards · {pockets}-pocket
      </p>
      {byline && <p className="truncate text-xs text-muted">{byline}</p>}
    </Link>
  );
}
