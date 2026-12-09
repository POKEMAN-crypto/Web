import type { CSSProperties, ReactNode } from "react";
import { coverEtch, coverSwatch } from "@/lib/binders/model";
import { CoverEmblem } from "./cover-emblem";

/**
 * A closed binder as a 3D object: leather front cover, rounded spine, the
 * edges of its pages along the top, and a shadow on the surface below. It is
 * turned slightly to show the spine, and turns towards you when its link is
 * hovered (styles: .binder-3d in globals.css). Purely decorative.
 * `children` sit on the front cover (e.g. a badge).
 */
export function BinderCover({ color, design = "none", children }: { color: string; design?: string; children?: ReactNode }) {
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
          {children}
        </div>
      </div>
    </div>
  );
}
