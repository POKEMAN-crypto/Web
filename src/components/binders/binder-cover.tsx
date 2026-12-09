import { coverSwatch } from "@/lib/binders/model";

/** A small binder cover: coloured, with a spine and ring hints. Purely decorative. */
export function BinderCover({ color, className = "" }: { color: string; className?: string }) {
  const swatch = coverSwatch(color);
  return (
    <div
      aria-hidden="true"
      className={`relative aspect-[4/5] w-full overflow-hidden rounded-r-lg rounded-l-sm shadow-lg shadow-black/50 ${className}`}
      style={{ background: `linear-gradient(135deg, ${swatch} 0%, color-mix(in srgb, ${swatch} 70%, black) 100%)` }}
    >
      <div className="absolute inset-y-0 left-0 w-[9%] bg-black/25" />
      <div className="absolute inset-y-[12%] left-[3%] flex flex-col justify-between">
        {[0, 1, 2].map((i) => (
          <span key={i} className="block h-[6px] w-[6px] rounded-full bg-white/25" />
        ))}
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(255,255,255,0.18),transparent_60%)]" />
    </div>
  );
}
