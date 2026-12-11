"use client";

import { useState, useTransition } from "react";
import { BoxForm } from "@/components/boxes/box-form";
import { Modal } from "@/components/ui/modal";
import type { BoxContents } from "@/lib/boxes/queries";
import { deleteBox, updateBox } from "../actions";

/** Rename, recolor, resize or delete a box. */
export function BoxSettingsDialog({ box, onClose }: { box: BoxContents; onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Modal title="Edit box" onClose={onClose}>
      <BoxForm
        initial={{ name: box.name, color: box.color, rowCount: box.row_count }}
        submitLabel="Save"
        pendingLabel="Saving…"
        onSubmit={(values) => updateBox(box.id, values)}
        onDone={onClose}
      >
        <div className="border-t border-border pt-4">
          {confirming ? (
            <div className="space-y-3">
              <p className="text-sm">
                Delete this box and everything in it{box.items.length > 0 ? ` (${box.items.length} cards and dividers)` : ""}? This can’t be undone.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await deleteBox(box.id);
                      if (!result.ok) setError(result.error);
                    })
                  }
                  className="rounded-lg bg-danger/15 px-3 py-2 text-sm font-medium text-danger hover:bg-danger/25 disabled:opacity-60"
                >
                  {pending ? "Deleting…" : "Yes, delete it"}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="px-3 py-2 text-sm text-muted hover:text-foreground">
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="-ml-3 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10">
              Delete box…
            </button>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      </BoxForm>
    </Modal>
  );
}
