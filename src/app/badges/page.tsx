import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listMyBadges } from "@/lib/badges/queries";
import { BadgeBox } from "./badge-box";

export const metadata: Metadata = {
  title: "Badge Box",
  robots: { index: false },
};

export default function BadgesPage() {
  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/collection" className="hover:text-foreground">
          Collection
        </Link>
      </nav>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Badge Box</h1>
      <Suspense fallback={<p className="text-muted">Bringing the box…</p>}>
        <Badges />
      </Suspense>
    </div>
  );
}

async function Badges() {
  return <BadgeBox badges={await listMyBadges()} />;
}
