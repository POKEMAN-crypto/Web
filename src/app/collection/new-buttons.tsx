"use client";

import { useState } from "react";
import { createBox } from "@/app/boxes/actions";
import { CreateBinderForm } from "@/app/binders/create-binder-form";
import { BoxForm } from "@/components/boxes/box-form";
import { Modal } from "@/components/ui/modal";

/** The collection's "New binder" and "New bulk box" buttons. */
export function NewButtons() {
  const [open, setOpen] = useState<"binder" | "box" | null>(null);

  if (open === "binder") return <CreateBinderForm onCancel={() => setOpen(null)} />;

  const button = "rounded-lg px-4 py-2.5 text-sm font-semibold";
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => setOpen("binder")} className={`${button} bg-accent text-accent-contrast transition-opacity hover:opacity-90`}>
        New binder
      </button>
      <button type="button" onClick={() => setOpen("box")} className={`${button} border border-border transition-colors hover:bg-surface-2`}>
        New bulk box
      </button>
      {open === "box" && (
        <Modal title="New bulk box" onClose={() => setOpen(null)}>
          <BoxForm submitLabel="Create box" pendingLabel="Creating…" onSubmit={createBox} />
        </Modal>
      )}
    </div>
  );
}
