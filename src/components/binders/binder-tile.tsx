import type { BadgeSet } from "@/lib/badges/model";
import Link from "next/link";
import { BinderCover } from "./binder-cover";
import { GoalMeter } from "./goal-meter";

interface BinderTileProps {
  href: string;
  name: string;
  coverColor: string;
  coverDesign?: string;
  /** Master Set progress, for goal binders. */
  goal?: { have: number; need: number };
  badges?: { id: string; set: BadgeSet | null; x: number; y: number }[];
  cardCount: number;
  capacity: number;
  pockets: number;
  /** Extra line under the counts, e.g. "by @kris". */
  byline?: string;
  isPublic?: boolean;
}

/** A closed binder in a grid, linking to it. */
export function BinderTile({ href, name, coverColor, coverDesign, goal, badges, cardCount, capacity, pockets, byline, isPublic }: BinderTileProps) {
  return (
    <Link href={href} className="group block rounded-lg outline-offset-4">
      <BinderCover color={coverColor} design={coverDesign} badges={badges}>
        {isPublic && (
          <span className="absolute right-[8%] top-[6%] rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            Public
          </span>
        )}
      </BinderCover>
      <p className="mt-3 truncate text-sm font-medium">{name}</p>
      {/* A Master Set's meter already says how full it is. */}
      {!goal && (
        <p className="text-xs text-muted">
          {cardCount} / {capacity} cards · {pockets}-pocket
        </p>
      )}
      {goal && <GoalMeter have={goal.have} need={goal.need} compact className="mt-1.5" />}
      {byline && <p className="truncate text-xs text-muted">{byline}</p>}
    </Link>
  );
}
