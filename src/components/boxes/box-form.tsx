"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import type { BoxResult } from "@/app/boxes/actions";
import { BOX_COLORS, BOX_NAME_MAX, DEFAULT_ROWS, MAX_ROWS } from "@/lib/boxes/model";
import { BoxPicture } from "./box-tile";

export interface BoxFormValues {
  name: string;
  color: string;
  rowCount: number;
}

interface BoxFormProps {
  initial?: BoxFormValues;
  submitLabel: string;
  pendingLabel: string;
  onSubmit: (values: BoxFormValues) => Promise<BoxResult>;
  onDone?: () => void;
  /** More controls under the form. */
  children?: ReactNode;
}

/** A bulk box's name, cardboard color and number of rows, with a preview. */
export function BoxForm({ initial, submitLabel, pendingLabel, onSubmit, onDone, children }: BoxFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState<string>(initial?.color ?? BOX_COLORS[0].code);
  const [rowCount, setRowCount] = useState(initial?.rowCount ?? DEFAULT_ROWS);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nameId = useId();
  const errorId = useId();

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await onSubmit({ name, color, rowCount });
          if (!result.ok) setError(result.error);
          else onDone?.();
        });
      }}
    >
      <div className="mx-auto w-48">
        <BoxPicture color={color} rows={rowCount} cards={rowCount * 70} />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={nameId} className="block text-sm font-medium">
          Name
        </label>
        <input
          id={nameId}
          required
          maxLength={BOX_NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Commons and doubles"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Rows</legend>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: MAX_ROWS }, (_, i) => i + 1).map((n) => (
            <label
              key={n}
              className="cursor-pointer rounded-lg border border-border bg-background px-4 py-2 text-sm has-[:checked]:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
            >
              <input type="radio" name="rows" value={n} checked={rowCount === n} onChange={() => setRowCount(n)} className="sr-only" />
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <ColorSwatches legend="Box color" name="box-color" colors={BOX_COLORS.map((c) => ({ code: c.code, label: c.label, color: c.face }))} value={color} onChange={setColor} />

      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? pendingLabel : submitLabel}
      </button>
      {children}
    </form>
  );
}

/** Round color choices. */
export function ColorSwatches({
  legend,
  name,
  colors,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  colors: { code: string; label: string; color: string }[];
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {colors.map((c) => (
          <label key={c.code} className="cursor-pointer">
            <input type="radio" name={name} value={c.code} checked={value === c.code} onChange={() => onChange(c.code)} className="peer sr-only" />
            <span
              title={c.label}
              className="block h-9 w-9 rounded-full border-2 border-transparent ring-1 ring-border peer-checked:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
              style={{ background: c.color }}
            />
            <span className="sr-only">{c.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
