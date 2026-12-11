import Link from "next/link";
import type { EarnedBadge } from "@/lib/badges/model";
import { MetalBadge } from "./metal-badge";

const SHOWN = 16;

/** Someone's badges on a velvet tray, newest first; each opens in their Badge Box. */
export function BadgeShelf({ badges, href }: { badges: EarnedBadge[]; href: string }) {
  const newest = [...badges].reverse();
  const place = "badge-banner__place grid h-16 w-16 place-items-center rounded-full sm:h-24 sm:w-24";
  return (
    <ul className="badge-banner flex flex-wrap justify-center gap-3 rounded-2xl p-4 sm:justify-start sm:gap-4 sm:p-6">
      {newest.slice(0, SHOWN).map((b) => {
        const name = b.set ? `${b.set.name}: ${b.name}` : b.name;
        return (
          <li key={b.id}>
            <Link href={`${href}?badge=${b.id}`} title={name} aria-label={name} className={`group ${place}`}>
              <MetalBadge set={b.set} className="h-15 w-15 transition-transform duration-300 motion-safe:group-hover:scale-110 sm:h-23 sm:w-23" />
            </Link>
          </li>
        );
      })}
      {badges.length > SHOWN && (
        <li>
          <Link href={href} aria-label={`All ${badges.length} badges`} className={`font-semibold text-[#f7dc9c] hover:text-white ${place}`}>
            +{badges.length - SHOWN}
          </Link>
        </li>
      )}
    </ul>
  );
}
