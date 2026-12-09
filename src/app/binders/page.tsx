import type { Metadata } from "next";
import { Suspense } from "react";
import { BinderTile } from "@/components/binders/binder-tile";
import { listMyBinders, listSharedWithMe } from "@/lib/binders/queries";
import { CreateBinderForm } from "./create-binder-form";

export const metadata: Metadata = {
  title: "My binders",
  robots: { index: false },
};

export default function BindersPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My binders</h1>
      <Suspense fallback={<p className="text-muted">Loading your binders…</p>}>
        <BinderList />
      </Suspense>
    </div>
  );
}

async function BinderList() {
  const [binders, shared] = await Promise.all([listMyBinders(), listSharedWithMe()]);

  return (
    <div className="space-y-10">
      {binders.length === 0 ? (
        <div className="space-y-5 rounded-2xl border border-dashed border-border p-6 sm:p-8">
          <div className="space-y-1">
            <p className="font-medium">You don’t have any binders yet.</p>
            <p className="text-sm text-muted">Create one, then click any pocket to put a card in it.</p>
          </div>
          <CreateBinderForm autoOpen />
        </div>
      ) : (
        <div className="space-y-6">
          <CreateBinderForm />
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {binders.map((b) => (
              <li key={b.id}>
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
                  isPublic={b.is_public}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {shared.length > 0 && (
        <section aria-labelledby="shared-heading" className="space-y-4">
          <h2 id="shared-heading" className="text-lg font-semibold tracking-tight">
            Shared with me
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {shared.map((b) => (
              <li key={b.id}>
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
                  byline={b.owner ? `by @${b.owner.username}` : undefined}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
