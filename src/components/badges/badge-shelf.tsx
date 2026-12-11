import Link from "next/link";
import type { EarnedBadge } from "@/lib/badges/model";
import { MetalBadge } from "./metal-badge";

const SHOWN = 8;

/** Someone's badges in one slim row, newest first; each opens in their Badge Box. */
export function BadgeShelf({ badges, href }: { badges: EarnedBadge[]; href: string }) {
  const newest = [...badges].reverse();
  const more = badges.length - SHOWN;
  return (
    <ul aria-label="Badges" className="flex items-center">
      {newest.slice(0, SHOWN).map((b) => {
        const name = b.set ? `${b.set.name}: ${b.name}` : b.name;
        return (
          <li key={b.id} className="relative -mr-1.5 hover:z-10 focus-within:z-10 sm:-mr-1">
            <Link
              href={`${href}?badge=${b.id}`}
              title={name}
              aria-label={name}
              className="block rounded-full transition-transform duration-200 motion-safe:hover:-translate-y-1 motion-safe:hover:scale-125"
            >
              <MetalBadge set={b.set} className="h-10 w-10 sm:h-11 sm:w-11" />
            </Link>
          </li>
        );
      })}
      <li className="ml-3">
        <Link
          href={href}
          aria-label={`Open the Badge Box, ${badges.length} ${badges.length === 1 ? "badge" : "badges"}`}
          title="Open the Badge Box"
          className="flex h-8 items-center rounded-full border border-[#b98a35]/50 px-2.5 text-xs font-semibold text-[#f3d692] transition-colors hover:border-[#f0c869] hover:bg-surface-2"
        >
          {more > 0 ? `+${more}` : "›"}
        </Link>
      </li>
    </ul>
  );
}
