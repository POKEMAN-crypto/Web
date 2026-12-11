import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { BadgeBoxBanner } from "@/components/badges/badge-box-banner";
import { BinderTile } from "@/components/binders/binder-tile";
import { BoxTile } from "@/components/boxes/box-tile";
import { listMyBadges } from "@/lib/badges/queries";
import { listMyBinders, listSharedWithMe, type BinderSummary } from "@/lib/binders/queries";
import { listMyBoxes } from "@/lib/boxes/queries";
import { CollectionSearch } from "./collection-search";
import { NewButtons } from "./new-buttons";

export const metadata: Metadata = {
  title: "Collection",
  robots: { index: false },
};

export default function CollectionPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Collection</h1>
      <Suspense fallback={<p className="text-muted">Loading your collection…</p>}>
        <Collection />
      </Suspense>
    </div>
  );
}

const grid = "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5";

async function Collection() {
  const [binders, boxes, shared, badges] = await Promise.all([listMyBinders(), listMyBoxes(), listSharedWithMe(), listMyBadges()]);

  return (
    <div className="space-y-10">
      <NewButtons />
      {(binders.length > 0 || boxes.length > 0) && <CollectionSearch />}
      <BadgeBoxBanner badges={badges} />

      {binders.length === 0 && boxes.length === 0 && (
        <div className="space-y-1 rounded-2xl border border-dashed border-border p-6 sm:p-8">
          <p className="font-medium">Your collection is empty.</p>
          <p className="text-sm text-muted">Make a binder for the cards you show off, or a bulk box to throw everything else in.</p>
        </div>
      )}

      {binders.length > 0 && (
        <Section id="binders" title="Binders">
          <ul className={grid}>
            {binders.map((b) => (
              <li key={b.id}>
                <Binder binder={b} isPublic={b.is_public} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {boxes.length > 0 && (
        <Section id="boxes" title="Bulk boxes">
          <ul className={grid}>
            {boxes.map((b) => (
              <li key={b.id}>
                <BoxTile id={b.id} name={b.name} color={b.color} rows={b.row_count} cards={b.card_count} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {shared.length > 0 && (
        <Section id="shared" title="Shared with me">
          <ul className={grid}>
            {shared.map((b) => (
              <li key={b.id}>
                <Binder binder={b} byline={b.owner ? `by @${b.owner.username}` : undefined} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function Binder({ binder: b, ...rest }: { binder: BinderSummary; isPublic?: boolean; byline?: string }) {
  return (
    <BinderTile
      href={`/binders/${b.id}`}
      name={b.name}
      coverColor={b.cover_color}
      coverDesign={b.cover_design}
      goal={b.goal_count > 0 ? { have: b.card_count, need: b.goal_count } : undefined}
      badges={b.badges}
      cardCount={b.card_count}
      capacity={b.page_count * b.pockets}
      pockets={b.pockets}
      {...rest}
    />
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4">
      <h2 id={`${id}-heading`} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}
