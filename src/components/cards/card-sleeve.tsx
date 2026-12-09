import type { CSSProperties, ReactNode } from "react";
import { sleeveColor } from "@/lib/binders/model";

/** A card in its sleeve (styles: .card-sleeve in globals.css). "clear" shows the card as it is. */
export function CardSleeve({
  sleeve,
  className = "",
  cardFace = false,
  children,
}: {
  sleeve: string;
  className?: string;
  /** Marks this as the card's outline for the binder's drag and drop. */
  cardFace?: boolean;
  children: ReactNode;
}) {
  const style = { "--sleeve": sleeveColor(sleeve) } as CSSProperties;
  return (
    <span data-sleeve={sleeve} data-card-face={cardFace ? "" : undefined} style={style} className={`card-sleeve ${className}`}>
      {children}
    </span>
  );
}
