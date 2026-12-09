import { goalPercent } from "@/lib/binders/model";

/**
 * Master Set progress: a bar plus "have / need · %". Gold with a star when
 * complete. `compact` is the one-line version for binder tiles.
 */
export function GoalMeter({ have, need, compact = false, className = "" }: { have: number; need: number; compact?: boolean; className?: string }) {
  const percent = goalPercent(have, need);
  const done = need > 0 && have >= need;
  const label = done ? `Master Set complete: all ${need} cards` : `Master Set: ${have} of ${need} cards, ${percent}% done`;
  return (
    <div className={className}>
      <div className={`flex items-baseline justify-between gap-2 ${compact ? "text-[11px]" : "text-sm"}`}>
        <span className={done ? "font-semibold text-[#e9c45a]" : "text-muted"}>{done ? "★ Complete" : "Master Set"}</span>
        <span className="tabular-nums text-muted">
          <span className="font-medium text-foreground">{have}</span> / {need} · {percent}%
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={need}
        aria-valuenow={have}
        aria-valuetext={`${percent}%`}
        className={`mt-1 overflow-hidden rounded-full bg-white/10 ${compact ? "h-1" : "h-2"}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${done ? "bg-gradient-to-r from-[#c9a227] to-[#f3dc85]" : "bg-accent"}`}
          style={{ width: `${need > 0 ? (have / need) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}
