import type { CSSProperties, ReactNode } from "react";
import { MetalBadge } from "@/components/badges/metal-badge";
import type { BadgeSet } from "@/lib/badges/model";
import { coverEtch, coverSwatch } from "@/lib/binders/model";
import { CoverEmblem } from "./cover-emblem";

/**
 * A closed binder as a 3D object: leather front cover, rounded spine, the
 * edges of its pages along the top, and a shadow on the surface below. It is
 * turned slightly to show the spine, and turns towards you when its link is
 * hovered (styles: .binder-3d in globals.css). Purely decorative.
 * `children` sit on the front cover (e.g. a badge).
 */
export function BinderCover({
  color,
  design = "none",
  badges = [],
  children,
}: {
  color: string;
  design?: string;
  /** Badges on the front cover, at fractions of its width and height. */
  badges?: { id: string; set: BadgeSet | null; x: number; y: number }[];
  children?: ReactNode;
}) {
  const style = { "--cover": coverSwatch(color), "--etch": coverEtch(color) } as CSSProperties;
  return (
    <div aria-hidden="true" className="binder-3d" style={style}>
      <div className="binder-3d__shadow" />
      <div className="binder-3d__body">
        <div className="binder-3d__back leather" />
        <div className="binder-3d__top" />
        <div className="binder-3d__spine leather" />
        <div className="binder-3d__front leather">
          <div className="binder-spine absolute inset-y-0 left-0 w-[11%]" />
          <div className="leather-stitch" style={{ left: "14%" }} />
          <CoverEmblem design={design} className="absolute left-[33%] top-[27%] w-[46%]" />
          {badges.map((b) => (
            <MetalBadge key={b.id} set={b.set} className="absolute w-[15%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%` }} />
          ))}
          {children}
        </div>
      </div>
    </div>
  );
}
