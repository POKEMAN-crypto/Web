"use client";

import { startTransition, useCallback, useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState } from "react";
import { moveItem, splitRows, type BoxItem } from "@/lib/boxes/model";
import type { BoxContents } from "@/lib/boxes/queries";
import { moveBoxItem, type BoxResult } from "../actions";
import { AddCardsDialog } from "./add-cards";
import { BoxCanvas } from "./box-canvas";
import { BoxCardDialog } from "./box-card";
import { BoxSettingsDialog } from "./box-settings";
import { DividerDialog } from "./divider-dialog";

type Dialog = { kind: "add" } | { kind: "settings" } | { kind: "divider"; id: string | null } | { kind: "card"; id: string } | null;

const button = "rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-surface-2";

/** A bulk box: the box itself, what's lifted out of it, and the tools around it. */
export function BoxView({ box, find = null }: { box: BoxContents; find?: string | null }) {
  const [items, moveNow] = useOptimistic(box.items, (list: BoxItem[], m: { id: string; row: number; before: string | null }) =>
    moveItem(list, m.id, m.row, m.before),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | null>(null);

  const rows = useMemo(() => splitRows(items, box.row_count), [items, box.row_count]);
  const focusRow = focus !== null && focus < box.row_count ? focus : null;
  const cardCount = items.filter((i) => i.kind === "card").length;
  const active = items.find((i) => i.id === activeId);
  const activeRow = active ? rows[active.row].filter((i) => i.kind === "card") : [];
  const activeCard = active?.kind === "card" ? box.cards[active.cardId] : undefined;
  const stage = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setDialog(null), []);
  const opened = dialog && "id" in dialog ? (items.find((i) => i.id === dialog.id) ?? null) : null;

  /** Zooms in on a row, or out to the whole box (null). */
  function look(row: number | null) {
    setFocus(row);
    setActiveId(null);
    if (row !== null) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      stage.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }
  }

  // Came here for one card: once the box is there, zoom in on its row and lift it.
  const showFound = useEffectEvent(() => {
    const item = items.find((i) => i.id === find);
    if (!item) return;
    look(item.row);
    setActiveId(item.id);
  });
  useEffect(() => {
    if (!find) return;
    const timer = setTimeout(showFound, 900);
    return () => clearTimeout(timer);
  }, [find]);

  /** Moves a card or divider on screen at once, then for real. */
  function move(id: string, row: number, before: string | null): Promise<BoxResult> {
    setError(null);
    return new Promise((resolve) => {
      startTransition(async () => {
        moveNow({ id, row, before });
        let result: BoxResult;
        try {
          result = await moveBoxItem(id, row, before);
        } catch {
          result = { ok: false, error: "Couldn't move it. Check your connection and try again." };
        }
        if (!result.ok) setError(result.error);
        resolve(result);
      });
    });
  }

  /** The card before or after one in its row (toward the back is after). */
  function step(id: string, by: number): string | null {
    const row = rows.find((r) => r.some((i) => i.id === id))?.filter((i) => i.kind === "card") ?? [];
    return row[row.findIndex((i) => i.id === id) + by]?.id ?? null;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{box.name}</h1>
          <p className="text-sm text-muted">
            {cardCount} {cardCount === 1 ? "card" : "cards"} · {box.row_count} {box.row_count === 1 ? "row" : "rows"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDialog({ kind: "add" })}
            className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            Throw in cards
          </button>
          <button type="button" onClick={() => setDialog({ kind: "divider", id: null })} className={button}>
            Add divider
          </button>
          <button type="button" onClick={() => setDialog({ kind: "settings" })} className={button}>
            Edit box
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div ref={stage} className="relative scroll-mt-[4.5rem] overflow-hidden rounded-2xl border border-border bg-[radial-gradient(ellipse_at_50%_30%,#232838,#0d0f15_75%)]">
        <BoxCanvas
          name={box.name}
          color={box.color}
          rowCount={box.row_count}
          items={items}
          cards={box.cards}
          focus={focusRow}
          onFocus={look}
          activeId={activeId}
          onActive={setActiveId}
          onInspect={(id) => setDialog({ kind: "card", id })}
          onDivider={(id) => setDialog({ kind: "divider", id })}
          onMove={(id, row, before) => void move(id, row, before)}
        />
        {items.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-[22%] text-center">
            <p className="font-medium">The box is empty.</p>
            <p className="text-sm text-muted">Throw in some cards to fill it up.</p>
          </div>
        )}
      </div>

      <div className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-2">
        <div aria-live="polite" className="min-w-0 text-sm">
          {active && activeCard ? (
            <>
              <p className="truncate font-medium">{activeCard.display_name}</p>
              <p className="truncate text-xs text-muted">{[`Row ${active.row + 1}, card ${activeRow.findIndex((i) => i.id === active.id) + 1} of ${activeRow.length}`, activeCard.set_name, activeCard.rarity].filter(Boolean).join(" · ")}</p>
            </>
          ) : (
            <p className="text-muted">
              {focusRow === null
                ? "Inspect a row to look through it up close. Hold a card to pick it up and carry it to another place or row."
                : rows[focusRow].length === 0
                  ? `Row ${focusRow + 1} is empty.`
                  : "Run your mouse or finger along the row, or scroll to go card by card. Click or tap the lifted card to look at it; hold it to carry it somewhere else."}
            </p>
          )}
        </div>
        {active && activeCard && (
          <div className="flex shrink-0 gap-1.5">
            <button type="button" aria-label="Card in front" onClick={() => setActiveId(step(active.id, -1) ?? active.id)} className={button}>
              ↓
            </button>
            <button type="button" aria-label="Card behind" onClick={() => setActiveId(step(active.id, 1) ?? active.id)} className={button}>
              ↑
            </button>
            <button type="button" onClick={() => setDialog({ kind: "card", id: active.id })} className={button}>
              Look at it
            </button>
          </div>
        )}
      </div>

      {dialog?.kind === "add" && <AddCardsDialog boxId={box.id} rowCount={box.row_count} row={focusRow} onClose={close} />}
      {dialog?.kind === "settings" && <BoxSettingsDialog box={box} onClose={close} />}
      {dialog?.kind === "divider" && (dialog.id === null || opened?.kind === "divider") && (
        <DividerDialog
          boxId={box.id}
          rows={rows}
          divider={opened?.kind === "divider" ? opened : null}
          startAt={active ? { row: active.row, before: active.id } : { row: focusRow ?? 0, before: null }}
          onMove={move}
          onClose={close}
        />
      )}
      {dialog?.kind === "card" && opened?.kind === "card" && box.cards[opened.cardId] && (
        <BoxCardDialog
          item={opened}
          card={box.cards[opened.cardId]}
          price={box.prices[box.cards[opened.cardId].cardmarket_id ?? -1] ?? null}
          rowCount={box.row_count}
          previous={step(opened.id, -1)}
          next={step(opened.id, 1)}
          onStep={(id) => {
            setActiveId(id);
            setDialog({ kind: "card", id });
          }}
          onMove={move}
          onClose={close}
        />
      )}
    </div>
  );
}
