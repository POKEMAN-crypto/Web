"use client";

import { useActionState, useState } from "react";
import { CoverDesignPicker } from "@/components/binders/cover-design-picker";
import { BinderCover } from "@/components/binders/binder-cover";
import {
  BINDER_NAME_MAX,
  COVER_COLORS,
  DEFAULT_COVER_DESIGN,
  DEFAULT_PAGE_COUNT,
  POCKET_LAYOUTS,
  type CoverDesign,
} from "@/lib/binders/model";
import { createBinder, type CreateBinderState } from "./actions";

const INITIAL: CreateBinderState = { error: null };

export function CreateBinderForm({ autoOpen = false }: { autoOpen?: boolean }) {
  const [open, setOpen] = useState(autoOpen);
  const [state, action, pending] = useActionState(createBinder, INITIAL);
  const [name, setName] = useState(state.values?.name ?? "");
  const [pockets, setPockets] = useState<number>(POCKET_LAYOUTS[0].pockets);
  const [color, setColor] = useState<string>(COVER_COLORS[0].code);
  const [design, setDesign] = useState<CoverDesign>(DEFAULT_COVER_DESIGN);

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
    <form
      action={action}
      className="grid w-full gap-x-8 gap-y-5 rounded-xl border border-border bg-surface p-5 sm:max-w-3xl sm:grid-cols-[minmax(0,1fr)_200px]"
    >
      <div className="space-y-5">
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
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Scarlet & Violet master set"
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "binder-error" : undefined}
            className="h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Pages</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {POCKET_LAYOUTS.map((layout) => (
              <label
                key={layout.pockets}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background p-3 has-[:checked]:border-accent"
              >
                <input
                  type="radio"
                  name="pockets"
                  value={layout.pockets}
                  checked={pockets === layout.pockets}
                  onChange={() => setPockets(layout.pockets)}
                  className="mt-1 accent-[var(--accent)]"
                />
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
            {COVER_COLORS.map((c) => (
              <label key={c.code} className="cursor-pointer">
                <input
                  type="radio"
                  name="cover_color"
                  value={c.code}
                  checked={color === c.code}
                  onChange={() => setColor(c.code)}
                  className="peer sr-only"
                />
                <span
                  title={c.label}
                  className="block h-9 w-9 rounded-full border-2 border-transparent ring-1 ring-border peer-checked:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
                  style={{ background: c.swatch }}
                />
                <span className="sr-only">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <CoverDesignPicker value={design} color={color} onChange={setDesign} />
      </div>

      <BinderPreview name={name} pockets={pockets} color={color} design={design} />

      <div className="space-y-5 sm:col-span-2">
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
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-surface-2"
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}

/** What the new binder will look like, updated as the form changes. */
function BinderPreview({ name, pockets, color, design }: { name: string; pockets: number; color: string; design: CoverDesign }) {
  const title = name.trim() || "Your binder";
  return (
    <div aria-hidden="true" className="mx-auto w-44 sm:sticky sm:top-24 sm:mx-0 sm:w-full sm:self-start">
      <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted">Preview</p>
      <BinderCover color={color} design={design}>
        <p
          className={`cover-etch-text absolute inset-x-[20%] line-clamp-2 break-words text-center text-[6cqw] font-semibold uppercase leading-tight tracking-[0.15em] ${
            design === "none" ? "top-[44%]" : "top-[77%]"
          }`}
        >
          {title}
        </p>
      </BinderCover>
      <p className="mt-3 truncate text-sm font-medium">{title}</p>
      <div className="mt-1 flex items-center gap-2 text-xs text-muted">
        <span className={`grid w-5 shrink-0 gap-px ${pockets === 12 ? "grid-cols-4" : "grid-cols-3"}`}>
          {Array.from({ length: pockets }, (_, i) => (
            <span key={i} className="aspect-[63/88] rounded-[1px] bg-muted/50" />
          ))}
        </span>
        {pockets}-pocket · {DEFAULT_PAGE_COUNT} pages · {pockets * DEFAULT_PAGE_COUNT} cards
      </div>
    </div>
  );
}
