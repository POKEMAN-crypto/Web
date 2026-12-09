"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { CardImage } from "@/components/cards/card-image";
import { CardSleeve } from "@/components/cards/card-sleeve";
import { Modal } from "@/components/ui/modal";
import {
  CONDITIONS,
  DEFAULT_CONDITION,
  DEFAULT_SLEEVE,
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
import { clearSlot, putCard } from "../actions";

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
        <CardPicker onPick={setPicked} onCancel={filled ? () => setPicked(filled.card) : undefined} />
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

function CardPicker({ onPick, onCancel }: { onPick: (card: SlotCard) => void; onCancel?: () => void }) {
  const [query, setQuery] = useState("");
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
                onClick={() => onPick(card)}
                className="group block w-full rounded-md text-left outline-offset-2"
              >
                <CardImage imageUrl={card.image_url} imageSource={card.image_source} alt="" quality="low" sizes="140px" className="transition-transform group-hover:-translate-y-0.5" />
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
    </div>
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
