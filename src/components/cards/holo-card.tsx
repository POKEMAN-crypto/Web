"use client";

import { useRef, type PointerEvent } from "react";
import type { Foil } from "@/lib/cards/foil";
import type { ImageLoading } from "@/lib/catalogue/constants";
import { CardImage } from "./card-image";
import { CardSleeve } from "./card-sleeve";

interface HoloCardProps {
  imageUrl: string | null;
  imageSource: string;
  hdUrl?: string | null;
  alt: string;
  foil: Foil;
  sizes?: string;
  loading?: ImageLoading;
  /** Let touch drags tilt the card in every direction (use inside dialogs). Otherwise vertical drags scroll the page. */
  lockTouch?: boolean;
  className?: string;
  /** Show the card in a coloured sleeve that tilts with it. */
  sleeve?: string;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * A card that tilts toward the pointer, with a moving glare and, for foil
 * cards, a holographic layer (styles: .holo-card in globals.css). Pointer
 * updates write CSS variables directly, so moving doesn't re-render React.
 */
export function HoloCard({ imageUrl, imageSource, hdUrl, alt, foil, sizes, loading, lockTouch = false, className = "", sleeve = "clear" }: HoloCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useRef<boolean | null>(null);

  function track(e: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    reducedMotion.current ??= window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rect = el.getBoundingClientRect();
    const x = clamp01((e.clientX - rect.left) / rect.width);
    const y = clamp01((e.clientY - rect.top) / rect.height);
    el.dataset.active = "";
    el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--o", "1");
    if (!reducedMotion.current) {
      el.style.setProperty("--rx", `${((0.5 - y) * 24).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${((x - 0.5) * 28).toFixed(2)}deg`);
    }
  }

  function reset() {
    const el = ref.current;
    if (!el) return;
    delete el.dataset.active;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--o", "0");
  }

  const inner = (
    <div className="holo-card__inner">
      <CardImage imageUrl={imageUrl} imageSource={imageSource} hdUrl={hdUrl} alt={alt} quality="high" sizes={sizes} loading={loading} />
      {foil !== "none" && imageUrl && <div aria-hidden="true" className="holo-card__foil" />}
      <div aria-hidden="true" className="holo-card__glare" />
    </div>
  );

  return (
    <div
      ref={ref}
      data-foil={imageUrl ? foil : "none"}
      onPointerMove={track}
      onPointerLeave={reset}
      onPointerCancel={reset}
      onPointerUp={(e) => {
        if (e.pointerType !== "mouse") reset();
      }}
      style={{ touchAction: lockTouch ? "none" : "pan-y" }}
      className={`holo-card ${className}`}
    >
      {sleeve === "clear" ? (
        inner
      ) : (
        <CardSleeve sleeve={sleeve}>{inner}</CardSleeve>
      )}
    </div>
  );
}
