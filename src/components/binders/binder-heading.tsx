import Link from "next/link";
import type { ReactNode } from "react";
import { coverSwatch } from "@/lib/binders/model";
import { profileHref } from "@/lib/profiles/model";

interface BinderHeadingProps {
  name: string;
  coverColor: string;
  cardCount: number;
  pockets: number;
  pageCount: number;
  /** Shown as "by @username" linking to the profile, for other people's binders. */
  ownerUsername?: string | null;
  children?: ReactNode;
}

/** A binder's title row: colour chip, name, counts, optional owner, and actions. */
export function BinderHeading({ name, coverColor, cardCount, pockets, pageCount, ownerUsername, children }: BinderHeadingProps) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-10 w-8 shrink-0 rounded-r-md rounded-l-sm shadow" style={{ background: coverSwatch(coverColor) }} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-muted">
            {ownerUsername && (
              <>
                by{" "}
                <Link href={profileHref(ownerUsername)} className="text-foreground hover:underline">
                  @{ownerUsername}
                </Link>{" "}
                ·{" "}
              </>
            )}
            {cardCount} / {pageCount * pockets} cards · {pockets}-pocket · {pageCount} pages
          </p>
        </div>
      </div>
      {children}
    </header>
  );
}
