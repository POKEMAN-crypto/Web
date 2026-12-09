"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { CardImage } from "@/components/cards/card-image";
import { CardSleeve } from "@/components/cards/card-sleeve";
import { Modal } from "@/components/ui/modal";
import {
  CONDITIONS,
  DEFAULT_CONDITION,
  DEFAULT_SLEEVE,
  MAX_CARDS_PER_ADD,
  SLEEVES,
  availableVariants,
  parseSleeve,
  sleeveLabel,
  variantLabel,
  type Condition,
  type Sleeve,
  type Variant,
} from "@/lib/binders/model";
import type { FilledSlot, SlotCard } from "@/lib/binders/queries";
import { clearSlot, putCard, putCards } from "../actions";

export interface PocketRef {
  page: number;
  slot: number;
}

interface SlotEditorProps {
  binderId: string;
  pocket: PocketRef;
  filled: FilledSlot | null;
  /** In a Master Set binder: the one card and version this pocket takes. */
  target?: { card: SlotCard; variant: string } | null;
  onClose: () => void;
}

/** Dialog for one pocket: pick a card (empty pocket) or edit/remove the card in it. */
export function SlotEditor({ binderId, pocket, filled, target, onClose }: SlotEditorProps) {
  const [picked, setPicked] = useState<SlotCard | null>(filled?.card ?? target?.card ?? null);
  const title = `Page ${pocket.page + 1}, pocket ${pocket.slot + 1}`;

  return (
    <Modal title={title} onClose={onClose} wide={!picked}>
      {picked ? (
        <CardDetailsForm
          key={picked.id}
          binderId={binderId}
          pocket={pocket}
          card={picked}
          initial={filled && filled.card.id === picked.id ? filled : null}
          canRemove={Boolean(filled)}
          lockedVariant={target?.variant}
          onChangeCard={target ? undefined : () => setPicked(null)}
          onDone={onClose}
        />
      ) : (
        <CardPicker
          onPick={setPicked}
          onCancel={filled ? () => setPicked(filled.card) : undefined}
          // Several at once only into an empty pocket of an ordinary binder.
          multi={!filled && !target ? { binderId, pocket, onDone: onClose } : undefined}
        />
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Card picker: live search against /api/cards/search
// ---------------------------------------------------------------------------

type PickerCard = SlotCard & { set_name: string };
type SearchResponse = { results: PickerCard[]; hasMore: boolean };

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; query: string; results: PickerCard[]; page: number; hasMore: boolean; loadingMore: boolean; moreFailed: boolean }
  | { status: "error" };

async function fetchCards(query: string, page: number, signal: AbortSignal): Promise<SearchResponse> {
  const res = await fetch(`/api/cards/search?q=${encodeURIComponent(query)}&page=${page}`, { signal });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

interface MultiAdd {
  binderId: string;
  pocket: PocketRef;
  onDone: () => void;
}

function CardPicker({ onPick, onCancel, multi }: { onPick: (card: SlotCard) => void; onCancel?: () => void; multi?: MultiAdd }) {
  const [query, setQuery] = useState("");
  // Empty pockets of ordinary binders: clicking cards picks them, one or several.
  const selecting = Boolean(multi);
  // Picked cards stay picked across searches, in the order they were picked.
  const [selection, setSelection] = useState<{ card: SlotCard; variant: Variant }[]>([]);
  const selectedIds = useMemo(() => new Set(selection.map((s) => s.card.id)), [selection]);
  const selectionFull = selection.length >= MAX_CARDS_PER_ADD;

  function toggle(card: SlotCard) {
    setSelection((list) =>
      list.some((s) => s.card.id === card.id)
        ? list.filter((s) => s.card.id !== card.id)
        : list.length >= MAX_CARDS_PER_ADD
          ? list
          : [...list, { card, variant: availableVariants(card)[0] }],
    );
  }
  const [lastSearch, setSearch] = useState<SearchState>({ status: "idle" });
  const moreRequest = useRef<AbortController | null>(null);
  const inputId = useId();
  // An empty box shows nothing, whatever the last search returned.
  const search: SearchState = query.trim() ? lastSearch : { status: "idle" };

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    // Debounce typing; abort the previous request (and any "show more") so a
    // slow, stale response can't overwrite newer results.
    moreRequest.current?.abort();
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearch({ status: "loading" });
      try {
        const body = await fetchCards(q, 1, controller.signal);
        setSearch({ status: "done", query: q, results: body.results, page: 1, hasMore: body.hasMore, loadingMore: false, moreFailed: false });
      } catch (err) {
        if (!controller.signal.aborted) setSearch({ status: "error" });
        if (!isAbort(err)) console.error(err);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function showMore() {
    if (search.status !== "done" || search.loadingMore || !search.hasMore) return;
    const current = search;
    const controller = new AbortController();
    moreRequest.current = controller;
    setSearch({ ...current, loadingMore: true, moreFailed: false });
    try {
      const body = await fetchCards(current.query, current.page + 1, controller.signal);
      const seen = new Set(current.results.map((c) => c.id));
      setSearch({
        ...current,
        results: [...current.results, ...body.results.filter((c) => !seen.has(c.id))],
        page: current.page + 1,
        hasMore: body.hasMore,
        loadingMore: false,
      });
    } catch (err) {
      if (!controller.signal.aborted) setSearch({ ...current, loadingMore: false, moreFailed: true });
      if (!isAbort(err)) console.error(err);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-sm font-medium">
          Find the card
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='e.g. "Slaking RS 12" or "charizard ex"'
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          autoFocus
          className="h-12 w-full rounded-lg border border-border bg-background px-4 text-base focus:border-focus focus:outline-none"
        />
      </div>

      {multi && <p className="text-xs text-muted">Tap one card or several to pick them. Search again to add more to your picks.</p>}

      <div role="status" aria-live="polite" className="text-sm text-muted">
        {search.status === "loading" && "Searching…"}
        {search.status === "error" && <span className="text-danger">Search failed. Check your connection and try again.</span>}
        {search.status === "done" &&
          (search.results.length
            ? `${search.results.length}${search.hasMore ? "+" : ""} cards found`
            : `No cards match “${query.trim()}”.`)}
      </div>

      {search.status === "done" && search.results.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {search.results.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => (selecting ? toggle(card) : onPick(card))}
                aria-pressed={selecting ? selectedIds.has(card.id) : undefined}
                disabled={selecting && selectionFull && !selectedIds.has(card.id)}
                className={`group relative block w-full rounded-md text-left outline-offset-2 disabled:opacity-50 ${selecting && selectedIds.has(card.id) ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""}`}
              >
                <CardImage imageUrl={card.image_url} imageSource={card.image_source} alt="" quality="low" sizes="140px" className="transition-transform group-hover:-translate-y-0.5" />
                {selecting && selectedIds.has(card.id) && (
                  <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-contrast shadow">
                    ✓
                  </span>
                )}
                <span className="mt-1 line-clamp-2 block text-xs font-medium leading-tight">{card.display_name}</span>
                <span className="block truncate text-[11px] text-muted">{card.set_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {search.status === "done" && search.hasMore && (
        <div className="flex flex-col items-center gap-2">
          {search.moreFailed && (
            <p role="alert" className="text-sm text-danger">
              Couldn’t load more cards. Try again.
            </p>
          )}
          <button
            type="button"
            onClick={showMore}
            disabled={search.loadingMore}
            className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-2 disabled:opacity-60"
          >
            {search.loadingMore ? "Loading…" : "Show more"}
          </button>
        </div>
      )}

      {onCancel && (
        <button type="button" onClick={onCancel} className="text-sm text-muted underline-offset-2 hover:text-foreground hover:underline">
          Keep the current card
        </button>
      )}

      {multi && selection.length > 0 && (
        <SelectionPanel
          multi={multi}
          onMoreOptions={selection.length === 1 ? () => onPick(selection[0].card) : undefined}
          selection={selection}
          full={selectionFull}
          onVariant={(id, variant) => setSelection((list) => list.map((s) => (s.card.id === id ? { ...s, variant } : s)))}
          onRemove={(id) => setSelection((list) => list.filter((s) => s.card.id !== id))}
        />
      )}
    </div>
  );
}

interface SelectionPanelProps {
  multi: MultiAdd;
  /** One card picked: open the full form (sleeve and so on) instead. */
  onMoreOptions?: () => void;
  selection: { card: SlotCard; variant: Variant }[];
  full: boolean;
  onVariant: (cardId: string, variant: Variant) => void;
  onRemove: (cardId: string) => void;
}

/** The picked cards, each with its version, one condition for all, and the add button. */
function SelectionPanel({ multi, onMoreOptions, selection, full, onVariant, onRemove }: SelectionPanelProps) {
  const [condition, setCondition] = useState<Condition>(DEFAULT_CONDITION);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const conditionId = useId();
  const headingId = useId();

  function add() {
    setError(null);
    startTransition(async () => {
      const result = await putCards({
        binderId: multi.binderId,
        page: multi.pocket.page,
        slot: multi.pocket.slot,
        condition,
        cards: selection.map((s) => ({ cardId: s.card.id, variant: s.variant })),
      });
      if (result.ok) multi.onDone();
      else setError(result.error);
    });
  }

  return (
    <section aria-labelledby={headingId} className="sticky bottom-0 -mx-1 space-y-3 rounded-xl border border-accent/40 bg-surface p-3 shadow-lg sm:p-4">
      <h3 id={headingId} className="text-sm font-semibold">
        {selection.length} {selection.length === 1 ? "card" : "cards"} picked{full ? " (the most at once)" : ""}
      </h3>
      <ul className="max-h-32 space-y-2 overflow-y-auto pr-1">
        {selection.map(({ card, variant }) => {
          const variants = availableVariants(card);
          return (
            <li key={card.id} className="flex items-center gap-3">
              <div className="w-9 shrink-0">
                <CardImage imageUrl={card.image_url} imageSource={card.image_source} alt="" quality="low" sizes="36px" />
              </div>
              <span className="min-w-0 flex-1 truncate text-sm">{card.display_name}</span>
              {variants.length > 1 ? (
                <select
                  aria-label={`Version of ${card.display_name}`}
                  value={variant}
                  onChange={(e) => onVariant(card.id, variants.find((v) => v === e.target.value) ?? variants[0])}
                  className="h-8 rounded-md border border-border bg-background px-1.5 text-xs focus:border-focus focus:outline-none"
                >
                  {variants.map((v) => (
                    <option key={v} value={v}>
                      {variantLabel(v)}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs text-muted">{variantLabel(variants[0])}</span>
              )}
              <button
                type="button"
                onClick={() => onRemove(card.id)}
                className="rounded-md px-2 py-1 text-muted hover:bg-surface-2 hover:text-foreground"
                aria-label={`Remove ${card.display_name}`}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
        <div className="space-y-1">
          <label htmlFor={conditionId} className="block text-xs text-muted">
            Condition (all)
          </label>
          <select
            id={conditionId}
            value={condition}
            onChange={(e) => setCondition(CONDITIONS.find((c) => c.code === e.target.value)?.code ?? DEFAULT_CONDITION)}
            className="h-10 rounded-lg border border-border bg-background px-2 text-sm focus:border-focus focus:outline-none"
          >
            {CONDITIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={pending}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Adding…" : selection.length === 1 ? "Put in binder" : `Put ${selection.length} in binder`}
        </button>
        {onMoreOptions && (
          <button type="button" onClick={onMoreOptions} disabled={pending} className="py-2 text-sm text-accent underline-offset-2 hover:underline">
            Choose a sleeve…
          </button>
        )}
      </div>
      <p className="text-xs text-muted">
        {selection.length === 1
          ? "It goes into this pocket, in a clear sleeve."
          : "They go into this pocket and the next empty ones, in clear sleeves. Pages are added if needed."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Condition + variant, save / remove
// ---------------------------------------------------------------------------

interface CardDetailsFormProps {
  binderId: string;
  pocket: PocketRef;
  card: SlotCard;
  initial: FilledSlot | null;
  canRemove: boolean;
  /** Master Set pocket: only this version fits. */
  lockedVariant?: string;
  /** Left out when the pocket takes only one card. */
  onChangeCard?: () => void;
  onDone: () => void;
}

function CardDetailsForm({ binderId, pocket, card, initial, canRemove, lockedVariant, onChangeCard, onDone }: CardDetailsFormProps) {
  const all = availableVariants(card);
  const variants = lockedVariant ? all.filter((v) => v === lockedVariant) : all;
  const initialVariant = variants.find((v) => v === initial?.variant) ?? variants[0];
  const initialCondition = CONDITIONS.find((c) => c.code === initial?.condition)?.code ?? DEFAULT_CONDITION;

  const [condition, setCondition] = useState<Condition>(initialCondition);
  const [variant, setVariant] = useState<Variant>(initialVariant);
  const [sleeve, setSleeve] = useState<Sleeve>(parseSleeve(initial?.sleeve) ?? DEFAULT_SLEEVE);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const conditionId = useId();

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) onDone();
      else setError(result.error);
    });
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => putCard({ binderId, page: pocket.page, slot: pocket.slot, cardId: card.id, condition, variant, sleeve }));
      }}
    >
      <div className="flex gap-4">
        <div className="w-28 shrink-0 sm:w-36">
          <CardSleeve sleeve={sleeve} className="transition-[padding,background-color] duration-200">
            <CardImage imageUrl={card.image_url} imageSource={card.image_source} alt={card.display_name} quality="low" sizes="144px" loading="eager" />
          </CardSleeve>
        </div>
        <div className="min-w-0 space-y-1">
          <p className="font-semibold leading-snug">{card.display_name}</p>
          {card.rarity && <p className="text-sm text-muted">{card.rarity}</p>}
          {onChangeCard ? (
            <button type="button" onClick={onChangeCard} className="pt-1 text-sm text-accent underline-offset-2 hover:underline">
              Choose a different card
            </button>
          ) : (
            <p className="pt-1 text-sm text-muted">This pocket is for this card in your Master Set.</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={conditionId} className="block text-sm font-medium">
          Condition
        </label>
        <select
          id={conditionId}
          value={condition}
          onChange={(e) => setCondition(CONDITIONS.find((c) => c.code === e.target.value)?.code ?? DEFAULT_CONDITION)}
          className="h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
        >
          {CONDITIONS.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} · {c.label}
            </option>
          ))}
        </select>
      </div>

      {variants.length > 1 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Variant</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => (
              <label
                key={v}
                className="cursor-pointer rounded-lg border border-border bg-background px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:text-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
              >
                <input type="radio" name="variant" value={v} checked={variant === v} onChange={() => setVariant(v)} className="sr-only" />
                {variantLabel(v)}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="text-sm text-muted">
          Variant: <span className="text-foreground">{variantLabel(variants[0])}</span>
        </p>
      )}

      <SleevePicker value={sleeve} onChange={setSleeve} />

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Saving…" : initial ? "Save changes" : "Put in binder"}
        </button>
        {canRemove &&
          (confirmRemove ? (
            <span className="flex items-center gap-2 text-sm">
              Remove this card?
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => clearSlot({ binderId, page: pocket.page, slot: pocket.slot }))}
                className="rounded-lg bg-danger/15 px-3 py-2 font-medium text-danger hover:bg-danger/25 disabled:opacity-60"
              >
                Yes, remove
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className="px-2 py-2 text-muted hover:text-foreground">
                No
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmRemove(true)} className="ml-auto rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10">
              Remove from binder
            </button>
          ))}
      </div>
    </form>
  );
}

/** Clear is the default; a colour is an extra the collector picks. */
function SleevePicker({ value, onChange }: { value: Sleeve; onChange: (sleeve: Sleeve) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="flex w-full items-baseline justify-between gap-2 text-sm font-medium">
        Sleeve
        <span className="text-xs font-normal text-muted">
          {value === DEFAULT_SLEEVE ? "Clear (default)" : sleeveLabel(value)}
        </span>
      </legend>
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {SLEEVES.map((s) => (
          <label
            key={s.code}
            className={`cursor-pointer ${s.code === DEFAULT_SLEEVE ? "mr-1 border-r border-border pr-2.5 sm:mr-1.5 sm:pr-3.5" : ""}`}
            title={s.code === DEFAULT_SLEEVE ? "Clear (default)" : s.label}
          >
            <input
              type="radio"
              name="sleeve"
              value={s.code}
              checked={value === s.code}
              onChange={() => onChange(s.code)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              data-sleeve={s.code}
              className="sleeve-swatch block h-7 w-5 rounded-[2px] sm:h-8 sm:w-6 ring-1 ring-white/15 transition-transform peer-checked:scale-110 peer-checked:ring-2 peer-checked:ring-accent peer-checked:ring-offset-2 peer-checked:ring-offset-surface peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-focus"
              style={{ backgroundColor: s.color }}
            />
            <span className="sr-only">{s.code === DEFAULT_SLEEVE ? "Clear (default)" : s.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
