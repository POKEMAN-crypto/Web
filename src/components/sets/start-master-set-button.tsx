"use client";

import { useState, useTransition } from "react";
import { startMasterSet } from "@/app/binders/actions";

export function StartMasterSetButton({ setId, returnTo }: { setId: string; returnTo: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            // On success the action redirects to the new binder.
            const result = await startMasterSet(setId, returnTo);
            if (!result.ok) setError(result.error);
          })
        }
        className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Creating binder…" : "Start Master Set"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </>
  );
}
