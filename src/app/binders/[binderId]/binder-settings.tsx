"use client";

import { useCallback, useId, useState, useTransition } from "react";
import { Modal } from "@/components/ui/modal";
import { CoverDesignPicker } from "@/components/binders/cover-design-picker";
import {
  BINDER_NAME_MAX,
  COVER_COLORS,
  DEFAULT_COVER_DESIGN,
  MAX_PAGE_COUNT,
  PAGES_PER_ADD,
  parseCoverDesign,
  type CoverDesign,
} from "@/lib/binders/model";
import { addPages, deleteBinder, updateBinder, type ActionResult } from "../actions";

interface BinderSettingsProps {
  binderId: string;
  name: string;
  coverColor: string;
  coverDesign: string;
  pageCount: number;
  cardCount: number;
  /** Master Set binders have exactly the pages their set needs. */
  isGoal?: boolean;
}

export function BinderSettings({ binderId, name, coverColor, coverDesign, pageCount, cardCount, isGoal = false }: BinderSettingsProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [pagesError, setPagesError] = useState<string | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const canAddPages = !isGoal && pageCount < MAX_PAGE_COUNT;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canAddPages && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await addPages(binderId);
              setPagesError(result.ok ? null : result.error);
            })
          }
          className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-60"
        >
          {pending ? "Adding…" : `+ ${PAGES_PER_ADD} pages`}
        </button>
      )}
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2">
        Edit binder
      </button>
      {pagesError && (
        <p role="alert" className="w-full text-sm text-danger">
          {pagesError}
        </p>
      )}
      {open && (
        <Modal title="Edit binder" onClose={close}>
          <EditForm
            binderId={binderId}
            name={name}
            coverColor={coverColor}
            coverDesign={coverDesign}
            cardCount={cardCount}
            onDone={close}
          />
        </Modal>
      )}
    </div>
  );
}

function EditForm({
  binderId,
  name,
  coverColor,
  coverDesign,
  cardCount,
  onDone,
}: Omit<BinderSettingsProps, "pageCount"> & { onDone: () => void }) {
  const [draftName, setDraftName] = useState(name);
  const [color, setColor] = useState(coverColor);
  const [design, setDesign] = useState<CoverDesign>(parseCoverDesign(coverDesign) ?? DEFAULT_COVER_DESIGN);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const nameId = useId();

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) onDone();
      else setError(result.error);
    });
  }

  return (
    <div className="space-y-6">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => updateBinder(binderId, { name: draftName, coverColor: color, coverDesign: design }));
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor={nameId} className="block text-sm font-medium">
            Name
          </label>
          <input
            id={nameId}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            required
            maxLength={BINDER_NAME_MAX}
            className="h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
          />
        </div>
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
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </form>

      <div className="space-y-3 border-t border-border pt-5">
        <p className="text-sm font-medium">Delete binder</p>
        {confirmDelete ? (
          <div className="space-y-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
            <p>
              Delete <strong>{name}</strong>
              {cardCount > 0 ? ` and the ${cardCount} ${cardCount === 1 ? "card" : "cards"} in it` : ""}? This can’t be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => deleteBinder(binderId))}
                className="rounded-lg bg-danger px-3 py-2 font-semibold text-black hover:opacity-90 disabled:opacity-60"
              >
                {pending ? "Deleting…" : "Yes, delete it"}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-lg px-3 py-2 hover:bg-surface-2">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10">
            Delete this binder…
          </button>
        )}
      </div>
    </div>
  );
}
