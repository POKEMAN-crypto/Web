import type { CSSProperties } from "react";
import { COVER_DESIGNS, coverEtch, coverSwatch, type CoverDesign } from "@/lib/binders/model";
import { CoverEmblem } from "./cover-emblem";

/** Cover designs as small leather swatches in the chosen cover colour. */
export function CoverDesignPicker({
  value,
  color,
  onChange,
}: {
  value: CoverDesign;
  color: string;
  onChange: (design: CoverDesign) => void;
}) {
  const style = { backgroundColor: coverSwatch(color), "--cover": coverSwatch(color), "--etch": coverEtch(color) } as CSSProperties;
  return (
    <fieldset className="space-y-2">
      <legend className="flex w-full items-baseline justify-between gap-2 text-sm font-medium">
        Cover design
        <span className="text-xs font-normal text-muted">{COVER_DESIGNS.find((d) => d.code === value)?.label}</span>
      </legend>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
        {COVER_DESIGNS.map((d) => (
          <label key={d.code} className="cursor-pointer" title={d.label}>
            <input
              type="radio"
              name="cover_design"
              value={d.code}
              checked={value === d.code}
              onChange={() => onChange(d.code)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              style={style}
              className="leather flex aspect-square items-center justify-center rounded-md ring-1 ring-white/10 transition-shadow peer-checked:ring-2 peer-checked:ring-accent peer-checked:ring-offset-2 peer-checked:ring-offset-surface peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-focus"
            >
              {d.code === "none" ? (
                <span className="cover-etch-text text-[10px] font-semibold uppercase tracking-wider">Plain</span>
              ) : (
                <CoverEmblem design={d.code} className="w-[78%]" />
              )}
            </span>
            <span className="sr-only">{d.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
