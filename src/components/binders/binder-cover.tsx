import { coverSwatch } from "@/lib/binders/model";

/** A closed binder: soft leather cover with stitching and a bound spine. Purely decorative. */
export function BinderCover({ color, className = "" }: { color: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`leather relative aspect-[4/5] w-full rounded-l-md rounded-r-2xl ${className}`}
      style={{ backgroundColor: coverSwatch(color) }}
    >
      <div className="binder-spine absolute inset-y-0 left-0 w-[11%] rounded-l-md" />
      <div className="leather-stitch" style={{ left: "14%" }} />
    </div>
  );
}
