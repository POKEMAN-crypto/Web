"use client";

import { useId, useState, useTransition } from "react";
import { ColorSwatches } from "@/components/boxes/box-form";
import { Modal } from "@/components/ui/modal";
import { DIVIDER_COLORS, DIVIDER_LABEL_MAX, dividerColor, type BoxDividerItem, type BoxItem } from "@/lib/boxes/model";
import { addDivider, removeBoxItem, updateDivider, type BoxResult } from "../actions";

interface DividerDialogProps {
  boxId: string;
  rows: BoxItem[][];
  /** The divider to edit, or null for a new one. */
  divider: BoxDividerItem | null;
  /** Where a new divider goes: in front of the lifted card, or at the front of the row. */
  startAt: { row: number; before: string | null };
  onMove: (id: string, row: number, before: string | null) => Promise<BoxResult>;
  onClose: () => void;
}

/** A divider's text and color, and where it stands. */
export function DividerDialog({ boxId, rows, divider, startAt, onMove, onClose }: DividerDialogProps) {
  const [label, setLabel] = useState(divider?.label ?? "");
  const [color, setColor] = useState<string>(divider?.color ?? DIVIDER_COLORS[0].code);
  const startRow = divider?.row ?? startAt.row;
  // Positions count the other items standing in front of the divider.
  const others = (r: number) => rows[r].filter((i) => i.id !== divider?.id);
  const startPosition = divider
    ? rows[divider.row].findIndex((i) => i.id === divider.id)
    : Math.max(0, rows[startAt.row].findIndex((i) => i.id === startAt.before));
  const [row, setRow] = useState(startRow);
  const [position, setPosition] = useState(startPosition);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const labelId = useId();
  const rowId = useId();
  const positionId = useId();

  const list = others(row);
  const place = Math.min(position, list.length);
  const look = dividerColor(color);
  const field = "h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none";

  function run(action: () => Promise<BoxResult>) {
    setError(null);
    startTransition(async () => {
      let result: BoxResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "That didn't work. Check your connection and try again." };
      }
      if (result.ok) onClose();
      else setError(result.error);
    });
  }

  function save() {
    const before = list[place]?.id ?? null;
    if (!divider) return run(() => addDivider({ boxId, row, before, label, color }));
    run(async () => {
      if (label !== divider.label || color !== divider.color) {
        const result = await updateDivider(divider.id, { label, color });
        if (!result.ok) return result;
      }
      return row === startRow && place === startPosition ? { ok: true } : onMove(divider.id, row, before);
    });
  }

  return (
    <Modal title={divider ? "Edit divider" : "Add divider"} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div aria-hidden="true" className="mx-auto h-24 w-44 overflow-hidden">
          <div className="h-32 rounded-t-md shadow-lg" style={{ background: `linear-gradient(rgba(255,255,255,.2), transparent 40%), ${look.color}`, color: look.ink }}>
            <p className="truncate px-3 pt-2 text-center font-bold">{label.trim() || "Divider"}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={labelId} className="block text-sm font-medium">
            Text
          </label>
          <input
            id={labelId}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={DIVIDER_LABEL_MAX}
            placeholder="e.g. Fire, Trainers, Base Set"
            className={field}
          />
        </div>

        <ColorSwatches legend="Color" name="divider-color" colors={DIVIDER_COLORS.map((c) => ({ ...c }))} value={color} onChange={setColor} />

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor={rowId} className="block text-sm font-medium">
              Row
            </label>
            <select id={rowId} value={row} onChange={(e) => setRow(Number(e.target.value))} className={field}>
              {rows.map((_, i) => (
                <option key={i} value={i}>
                  Row {i + 1}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor={positionId} className="block text-sm font-medium">
              Cards in front
            </label>
            <input
              id={positionId}
              type="number"
              inputMode="numeric"
              min={0}
              max={list.length}
              value={place}
              onChange={(e) => setPosition(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              className={field}
            />
          </div>
        </div>
        <p className="text-xs text-muted">In the box you can also drag a divider by its tab, like the cards. On a phone, hold it for a moment first.</p>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Saving…" : divider ? "Save" : "Add divider"}
          </button>
          {divider && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => removeBoxItem(divider.id))}
              className="ml-auto rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10 disabled:opacity-60"
            >
              Remove divider
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
