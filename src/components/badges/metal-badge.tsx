"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import { BadgeStar } from "@/components/binders/badge-star";
import type { BadgeSet } from "@/lib/badges/model";

/**
 * A Master Set's badge as the metal one in the Badge Box, with the set's icon
 * in the middle; a drawn star until (or where) that can't be shown. Sized by
 * its container. Decorative; callers label it.
 */
export function MetalBadge({ set = null, className = "", style }: { set?: BadgeSet | null; className?: string; style?: CSSProperties }) {
  const [portrait, setPortrait] = useState<{ of: string | undefined; url: string } | null>(null);

  useEffect(() => {
    let gone = false;
    import("@/lib/badges/portraits")
      .then(({ badgePortrait }) => badgePortrait(set))
      .then(
        (url) => !gone && setPortrait({ of: set?.id, url }),
        // The drawn star stays.
        () => {},
      );
    return () => {
      gone = true;
    };
  }, [set]);

  if (!portrait || portrait.of !== set?.id) return <BadgeStar className={className} style={style} />;
  return (
    <Image
      src={portrait.url}
      alt=""
      width={224}
      height={224}
      unoptimized
      draggable={false}
      style={style}
      className={`drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)] ${className}`}
    />
  );
}
