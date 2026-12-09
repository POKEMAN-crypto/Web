import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BinderCover } from "@/components/binders/binder-cover";
import { listMyBinders } from "@/lib/binders/queries";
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
  const binders = await listMyBinders();

  if (binders.length === 0) {
    return (
      <div className="space-y-5 rounded-2xl border border-dashed border-border p-6 sm:p-8">
        <div className="space-y-1">
          <p className="font-medium">You don’t have any binders yet.</p>
          <p className="text-sm text-muted">Create one, then click any pocket to put a card in it.</p>
        </div>
        <CreateBinderForm autoOpen />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <CreateBinderForm />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        {binders.map((binder) => {
          const capacity = binder.page_count * binder.pockets;
          return (
            <li key={binder.id}>
              <Link href={`/binders/${binder.id}`} className="group block rounded-lg outline-offset-4">
                <div className="transition-transform duration-200 group-hover:-translate-y-1">
                  <BinderCover color={binder.cover_color} />
                </div>
                <p className="mt-2 truncate text-sm font-medium">{binder.name}</p>
                <p className="text-xs text-muted">
                  {binder.card_count} / {capacity} cards · {binder.pockets}-pocket
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
