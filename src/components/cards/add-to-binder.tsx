"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { addCardOptions, addCardToBinder, type AddCardOptions } from "@/app/binders/add-card-actions";
import { Modal } from "@/components/ui/modal";
import { CONDITIONS, DEFAULT_CONDITION, coverSwatch, parseCondition, variantLabel, type Condition, type Variant } from "@/lib/binders/model";

const PLUS = (
  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5">
    <path fill="currentColor" d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
  </svg>
);

/** Adds a card to one of the visitor's binders: a round + on a card's corner, or (full) a wide button. */
export function AddToBinder({ cardId, cardName, full = false }: { cardId: string; cardName: string; full?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={full ? undefined : `Add ${cardName} to a binder`}
        title={full ? undefined : "Add to a binder"}
        className={
          full
            ? "flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            : "pointer-events-auto absolute bottom-1.5 right-1.5 z-[1] grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-black/70 text-white shadow-lg transition-colors hover:border-accent hover:bg-accent hover:text-accent-contrast"
        }
      >
        {PLUS}
        {full && "Add to a binder"}
      </button>
      {open && <AddDialog cardId={cardId} cardName={cardName} onClose={() => setOpen(false)} />}
    </>
  );
}

// The binder last added to, ready for the next card.
let lastBinder: string | null = null;

function AddDialog({ cardId, cardName, onClose }: { cardId: string; cardName: string; onClose: () => void }) {
  const pathname = usePathname();
  const [options, setOptions] = useState<AddCardOptions | null | "loading" | "failed">("loading");
  const [binderId, setBinderId] = useState<string | null>(null);
  const [variant, setVariant] = useState<Variant>("normal");
  const [condition, setCondition] = useState<Condition>(DEFAULT_CONDITION);
  const [added, setAdded] = useState<{ binderId: string; name: string; page: number; slot: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const conditionId = useId();

  useEffect(() => {
    let gone = false;
    addCardOptions(cardId).then(
      (o) => {
        if (gone) return;
        setOptions(o);
        if (!o) return;
        setVariant(o.variants[0] ?? "normal");
        setBinderId((o.binders.find((b) => b.id === lastBinder) ?? o.binders[0])?.id ?? null);
      },
      () => !gone && setOptions("failed"),
    );
    return () => {
      gone = true;
    };
  }, [cardId]);

  function add() {
    if (!binderId || !options || typeof options === "string") return;
    const binder = options.binders.find((b) => b.id === binderId);
    if (!binder) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await addCardToBinder({ binderId, cardId, variant, condition });
        if (result.ok) {
          lastBinder = binderId;
          setAdded({ binderId, name: binder.name, page: result.page, slot: result.slot });
        } else setError(result.error);
      } catch {
        setError("That didn't work. Check your connection and try again.");
      }
    });
  }

  const primary = "rounded-lg bg-accent px-5 py-2.5 text-center text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60";
  const secondary = "rounded-lg border border-border px-4 py-2.5 text-center text-sm hover:bg-surface-2";

  return (
    <Modal title="Add to a binder" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm font-medium">{cardName}</p>

        {options === "loading" && <p className="text-sm text-muted">Finding your binders…</p>}
        {options === "failed" && <p className="text-sm text-danger">Couldn&apos;t load your binders. Close this and try again.</p>}
        {options === null && (
          <div className="space-y-3">
            <p className="text-sm text-muted">Sign in to add cards to your binders.</p>
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className={`block ${primary}`}>
              Sign in
            </Link>
          </div>
        )}

        {options && typeof options === "object" && options.binders.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted">You don&apos;t have a binder for this card yet.</p>
            <Link href="/collection" className={`block ${primary}`}>
              Make a binder
            </Link>
          </div>
        )}

        {added ? (
          <div className="space-y-4">
            <p role="status" className="rounded-lg border border-[#4ade80]/30 bg-[#4ade80]/10 px-4 py-3 text-sm">
              Added to <strong>{added.name}</strong>, page {added.page + 1}.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onClose} autoFocus className={primary}>
                Keep browsing
              </button>
              <Link href={`/binders/${added.binderId}?find=${added.page + 1}-${added.slot + 1}`} className={secondary}>
                Show it in the binder
              </Link>
            </div>
          </div>
        ) : (
          options &&
          typeof options === "object" &&
          options.binders.length > 0 && (
            <>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Binder</legend>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {options.binders.map((b) => (
                    <label
                      key={b.id}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-background px-3 py-2.5 text-sm has-[:checked]:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
                    >
                      <input type="radio" name="binder" value={b.id} checked={binderId === b.id} onChange={() => setBinderId(b.id)} className="sr-only" />
                      <span aria-hidden="true" className="h-6 w-5 shrink-0 rounded-sm ring-1 ring-white/20" style={{ backgroundColor: coverSwatch(b.coverColor) }} />
                      <span className="min-w-0 flex-1 truncate">{b.name}</span>
                      {b.isGoal && <span className="shrink-0 text-xs text-accent">Master Set</span>}
                    </label>
                  ))}
                </div>
              </fieldset>
              {options.variants.length > 1 && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Version</legend>
                  <div className="flex flex-wrap gap-2">
                    {options.variants.map((v) => (
                      <label
                        key={v}
                        className="cursor-pointer rounded-lg border border-border bg-background px-3 py-2 text-sm has-[:checked]:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
                      >
                        <input type="radio" name="variant" value={v} checked={variant === v} onChange={() => setVariant(v)} className="sr-only" />
                        {variantLabel(v)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className="space-y-1.5">
                <label htmlFor={conditionId} className="block text-sm font-medium">
                  Condition
                </label>
                <select
                  id={conditionId}
                  value={condition}
                  onChange={(e) => setCondition(parseCondition(e.target.value) ?? DEFAULT_CONDITION)}
                  className="h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
                >
                  {CONDITIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.label}
                    </option>
                  ))}
                </select>
              </div>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <button type="button" onClick={add} disabled={pending || !binderId} className={`w-full ${primary}`}>
                {pending ? "Adding…" : "Add to binder"}
              </button>
            </>
          )
        )}
      </div>
    </Modal>
  );
}
