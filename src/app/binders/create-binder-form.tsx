"use client";

import { useActionState, useState } from "react";
import { BINDER_NAME_MAX, COVER_COLORS, POCKET_LAYOUTS } from "@/lib/binders/model";
import { createBinder, type CreateBinderState } from "./actions";

const INITIAL: CreateBinderState = { error: null };

export function CreateBinderForm({ autoOpen = false }: { autoOpen?: boolean }) {
  const [open, setOpen] = useState(autoOpen);
  const [state, action, pending] = useActionState(createBinder, INITIAL);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
      >
        New binder
      </button>
    );
  }

  return (
    <form action={action} className="w-full space-y-5 rounded-xl border border-border bg-surface p-5 sm:max-w-lg">
      <h2 className="text-lg font-semibold">New binder</h2>

      <div className="space-y-1.5">
        <label htmlFor="binder-name" className="block text-sm font-medium">
          Name
        </label>
        <input
          id="binder-name"
          name="name"
          required
          maxLength={BINDER_NAME_MAX}
          defaultValue={state.values?.name ?? ""}
          placeholder="e.g. Scarlet & Violet master set"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "binder-error" : undefined}
          className="h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Pages</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {POCKET_LAYOUTS.map((layout, i) => (
            <label
              key={layout.pockets}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background p-3 has-[:checked]:border-accent"
            >
              <input type="radio" name="pockets" value={layout.pockets} defaultChecked={i === 0} className="mt-1 accent-[var(--accent)]" />
              <span>
                <span className="block text-sm font-medium">{layout.label}</span>
                <span className="block text-xs text-muted">{layout.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Cover colour</legend>
        <div className="flex flex-wrap gap-2">
          {COVER_COLORS.map((color, i) => (
            <label key={color.code} className="cursor-pointer">
              <input type="radio" name="cover_color" value={color.code} defaultChecked={i === 0} className="peer sr-only" />
              <span
                title={color.label}
                className="block h-9 w-9 rounded-full border-2 border-transparent ring-1 ring-border peer-checked:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
                style={{ background: color.swatch }}
              />
              <span className="sr-only">{color.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {state.error && (
        <p id="binder-error" role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create binder"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-surface-2">
          Cancel
        </button>
      </div>
    </form>
  );
}
