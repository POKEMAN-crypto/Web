import Link from "next/link";
import { BadgeStar } from "@/components/binders/badge-star";

/** The way from the Collection to the Badge Box: a velvet-lined strip with the newest places in it. */
export function BadgeBoxBanner({ count }: { count: number }) {
  return (
    <Link href="/badges" className="badge-banner group relative flex items-center gap-4 overflow-hidden rounded-2xl p-4 sm:gap-6 sm:px-7 sm:py-5">
      <span aria-hidden="true" className="flex shrink-0 gap-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`badge-banner__place grid h-14 w-14 place-items-center rounded-full sm:h-16 sm:w-16 ${i ? "max-sm:hidden" : ""}`}>
            {i < count && <BadgeStar className="h-11 w-11 transition-transform duration-300 motion-safe:group-hover:scale-110 sm:h-12 sm:w-12" />}
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-lg font-semibold tracking-wide text-[#f7dc9c] sm:text-xl">Badge Box</span>
        <span className="block text-sm text-[#f0d3d0]">
          {count === 0 ? "Empty for now. Complete a Master Set to earn your first badge." : `${count} ${count === 1 ? "badge" : "badges"} earned`}
        </span>
      </span>
      <span aria-hidden="true" className="shrink-0 text-2xl text-[#f3d692] transition-transform motion-safe:group-hover:translate-x-1">
        ›
      </span>
    </Link>
  );
}
