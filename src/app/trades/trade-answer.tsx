"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import type { BinderChoice } from "@/lib/trades/queries";
import { answerTradeOffer, cancelTradeOffer } from "./actions";

const button = "rounded-lg px-4 py-2.5 text-sm disabled:opacity-60";

/** Accept (choosing where the new cards go) or decline an offer someone sent. */
export function AnswerOffer({ tradeId, getsCards, gives, binders }: { tradeId: string; getsCards: number; gives: number; binders: BinderChoice[] }) {
  const [binderId, setBinderId] = useState(binders[0]?.id ?? "");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const selectId = useId();
  const noBinder = getsCards > 0 && binders.length === 0;

  function answer(accept: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await answerTradeOffer(tradeId, accept, getsCards > 0 ? binderId : null);
      if (!result.ok) {
        setError(result.error);
        setConfirming(false);
      }
    });
  }

  return (
    <div className="space-y-3">
      {getsCards > 0 &&
        (noBinder ? (
          <p className="text-sm text-muted">
            <Link href="/collection" className="text-foreground underline underline-offset-2">
              Make a binder
            </Link>{" "}
            first, so the cards you get have somewhere to go. (Master Set binders can’t take traded cards.)
          </p>
        ) : (
          <div className="space-y-1">
            <label htmlFor={selectId} className="block text-xs text-muted">
              Put the {getsCards === 1 ? "card" : `${getsCards} cards`} you get in
            </label>
            <select
              id={selectId}
              value={binderId}
              onChange={(e) => setBinderId(e.target.value)}
              disabled={pending}
              className="h-10 w-full max-w-xs rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none"
            >
              {binders.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        ))}

      {confirming ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3 text-sm">
          <p>
            {gives > 0
              ? `${gives === 1 ? "Your card leaves" : `${gives} of your cards leave`} your binders, and ${getsCards ? "theirs go into yours" : "you get nothing back"}. This can’t be undone.`
              : "Their cards go into your binder. This can’t be undone."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => answer(true)} className={`${button} bg-accent font-semibold text-accent-contrast hover:opacity-90`}>
              {pending ? "Trading…" : "Yes, trade"}
            </button>
            <button type="button" disabled={pending} onClick={() => setConfirming(false)} className={`${button} border border-border hover:bg-surface`}>
              Back
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending || noBinder}
            onClick={() => setConfirming(true)}
            className={`${button} bg-accent font-semibold text-accent-contrast hover:opacity-90`}
          >
            Accept…
          </button>
          <button type="button" disabled={pending} onClick={() => answer(false)} className={`${button} border border-border hover:bg-surface-2`}>
            {pending ? "Declining…" : "Decline"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Takes back an offer that hasn't been answered yet. */
export function CancelOffer({ tradeId }: { tradeId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await cancelTradeOffer(tradeId);
            if (!result.ok) setError(result.error);
          })
        }
        className={`${button} border border-border hover:bg-surface-2`}
      >
        {pending ? "Cancelling…" : "Cancel offer"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
