import Link from "next/link";
import { BinderCover } from "./binder-cover";

interface BinderTileProps {
  href: string;
  name: string;
  coverColor: string;
  coverDesign?: string;
  cardCount: number;
  capacity: number;
  pockets: number;
  /** Extra line under the counts, e.g. "by @kris". */
  byline?: string;
  isPublic?: boolean;
}

/** A closed binder in a grid, linking to it. */
export function BinderTile({ href, name, coverColor, coverDesign, cardCount, capacity, pockets, byline, isPublic }: BinderTileProps) {
  return (
    <Link href={href} className="group block rounded-lg outline-offset-4">
      <BinderCover color={coverColor} design={coverDesign}>
        {isPublic && (
          <span className="absolute right-[8%] top-[6%] rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            Public
          </span>
        )}
      </BinderCover>
      <p className="mt-3 truncate text-sm font-medium">{name}</p>
      <p className="text-xs text-muted">
        {cardCount} / {capacity} cards · {pockets}-pocket
      </p>
      {byline && <p className="truncate text-xs text-muted">{byline}</p>}
    </Link>
  );
}
