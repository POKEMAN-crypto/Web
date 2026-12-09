"use client";

import { useState, useTransition } from "react";
import { removeShare } from "../actions";

/** Lets someone a binder was shared with take it off their "Shared with me" list. */
export function LeaveButton({ binderId }: { binderId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await removeShare(binderId, null);
            if (!result.ok) setError(result.error);
          })
        }
        className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-60"
      >
        {pending ? "Removing…" : "Remove from my list"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
