"use client";

import { useState, useTransition } from "react";
import { fillMasterSet } from "../actions";

/** "Fill all missing cards" for a Master Set binder, with a confirm step. */
export function FillMasterSet({ binderId, missing }: { binderId: string; missing: number }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (missing <= 0) return null;

  const fill = () =>
    startTransition(async () => {
      setError(null);
      const result = await fillMasterSet(binderId);
      if (result.ok) setConfirming(false);
      else setError(result.error);
    });

  return (
    <div className="mx-auto mb-5 max-w-md text-center text-sm">
      {confirming ? (
        <div className="space-y-3 rounded-lg border border-border bg-surface p-3 text-left">
          <p>
            Put all {missing} missing {missing === 1 ? "card" : "cards"} in their pockets as Near Mint, in clear sleeves? You can change or remove
            any of them afterwards.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={fill}
              className="rounded-lg bg-accent px-3 py-2 font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-60"
            >
              {pending ? "Filling…" : "Yes, fill them"}
            </button>
            <button type="button" disabled={pending} onClick={() => setConfirming(false)} className="rounded-lg px-3 py-2 hover:bg-surface-2">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="rounded-lg px-3 py-1.5 text-muted underline-offset-2 hover:text-foreground hover:underline">
          Fill all missing cards…
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
