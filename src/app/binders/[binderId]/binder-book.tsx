"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CardImage } from "@/components/cards/card-image";
import { CardSleeve } from "@/components/cards/card-sleeve";
import { foilFor } from "@/lib/cards/foil";
import { conditionLabel, coverSwatch, variantLabel } from "@/lib/binders/model";
import type { FilledSlot } from "@/lib/binders/queries";
import { clearSlot, moveCard, putCard } from "../actions";
import { CardInspector } from "./card-inspector";
import { SlotEditor, type PocketRef } from "./slot-editor";
import { CardDragContext, samePocket, useCardDrag, useCardDragContext, type CardDragState } from "./use-card-drag";
import { usePageFlip, type Flip } from "./use-page-flip";

type SlotMap = ReadonlyMap<string, FilledSlot>;
type OpenPocket = (pocket: PocketRef) => void;

interface BinderBookProps {
  /** The owner's binder id; left out for read-only viewing. */
  binderId?: string;
  pockets: number;
  pageCount: number;
  coverColor: string;
  slots: FilledSlot[];
  /** 0-based page to open at. */
  initialPage: number;
}

/**
 * The open binder. Wide screens show a two-page spread that turns around the
 * spine; narrow screens show one page that turns from its left edge. Both are
 * rendered and CSS shows one, so the server HTML matches every screen size.
 */
export function BinderBook({ binderId, pockets, pageCount, coverColor, slots, initialPage }: BinderBookProps) {
  const editable = binderId !== undefined;
  const [page, setPage] = useState(() => Math.min(Math.max(initialPage, 0), pageCount - 1));
  const [active, setActive] = useState<{ pocket: PocketRef; mode: "inspect" | "edit" } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [, startTransition] = useTransition();

  // Moves and removals show at once; the server's answer (via refresh) replaces
  // them, and a failed save falls back to the server's slots automatically.
  const [shownSlots, applyChange] = useOptimistic(slots, applySlotChange);
  const bySlot = useMemo<SlotMap>(() => new Map(shownSlots.map((s) => [key(s), s])), [shownSlots]);
  const activeFilled = active ? (bySlot.get(key(active.pocket)) ?? null) : null;

  const goToPage = useCallback((p: number) => {
    setPage(p);
    // Keeps the page in the URL (shareable, survives reload) without a server round trip.
    window.history.replaceState(null, "", `?page=${p + 1}`);
  }, []);

  const openPocket = useCallback<OpenPocket>(
    (pocket) => setActive({ pocket, mode: bySlot.has(key(pocket)) ? "inspect" : "edit" }),
    [bySlot],
  );
  const close = useCallback(() => setActive(null), []);
  const dismissNotice = useCallback(() => setNotice(null), []);

  const move = useCallback(
    (from: PocketRef, to: PocketRef) => {
      startTransition(async () => {
        applyChange({ type: "move", from, to });
        if (!binderId) return;
        const result = await moveCard({ binderId, from, to });
        if (!result.ok) setNotice({ kind: "error", text: result.error });
      });
    },
    [applyChange, binderId],
  );

  const remove = useCallback(
    (from: PocketRef, filled: FilledSlot) => {
      startTransition(async () => {
        applyChange({ type: "remove", at: from });
        if (!binderId) return;
        const result = await clearSlot({ binderId, page: from.page, slot: from.slot });
        setNotice(result.ok ? { kind: "removed", filled } : { kind: "error", text: result.error });
      });
    },
    [applyChange, binderId],
  );

  const undoRemove = useCallback(
    (filled: FilledSlot) => {
      setNotice(null);
      if (!binderId) return;
      if (bySlot.has(key(filled))) {
        setNotice({ kind: "error", text: "That pocket has a card in it now, so the removed card can’t go back there." });
        return;
      }
      startTransition(async () => {
        applyChange({ type: "put", slot: filled });
        const result = await putCard({
          binderId,
          page: filled.page,
          slot: filled.slot,
          cardId: filled.card.id,
          condition: filled.condition,
          variant: filled.variant,
          sleeve: filled.sleeve,
        });
        if (!result.ok) setNotice({ kind: "error", text: result.error });
      });
    },
    [applyChange, binderId, bySlot],
  );

  // Holding a lifted card at the binder's edge turns the page of whichever book is showing.
  const flipControls = useRef<Partial<Record<BookMode, FlipControls>>>({});
  const registerControls = useCallback((mode: BookMode, controls: FlipControls) => {
    flipControls.current[mode] = controls;
  }, []);
  const turnFromEdge = useCallback((direction: "next" | "prev") => {
    const mode: BookMode = window.matchMedia("(min-width: 1024px)").matches ? "spread" : "single";
    flipControls.current[mode]?.[direction]();
  }, []);

  const { api: dragApi, floatRef, swingRef, isDragging } = useCardDrag({ onDrop: move, onRemove: remove, onEdge: turnFromEdge });

  const shared = { pockets, pageCount, coverColor, slots: bySlot, onOpen: openPocket, editable, isDragging, registerControls };

  return (
    <CardDragContext.Provider value={dragApi}>
      <div className="hidden lg:block">
        <SpreadBook {...shared} page={page} onPage={goToPage} />
      </div>
      <div className="lg:hidden">
        <SingleBook {...shared} page={page} onPage={goToPage} />
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        {editable
          ? "Hold a card to pick it up: drop it on another pocket to move it, or outside the binder to remove it."
          : "Tap or click a card to look at it closely."}
      </p>

      {dragApi.state && <FloatingCard state={dragApi.state} floatRef={floatRef} swingRef={swingRef} />}
      <NoticeBar notice={notice} onUndo={undoRemove} onDismiss={dismissNotice} />

      {active?.mode === "inspect" && activeFilled ? (
        <CardInspector
          filled={activeFilled}
          edit={
            editable
              ? {
                  pageCount,
                  pockets,
                  onMove: (to) => {
                    setActive(null);
                    move(active.pocket, to);
                  },
                  onEdit: () => setActive({ pocket: active.pocket, mode: "edit" }),
                }
              : undefined
          }
          onClose={close}
        />
      ) : active && binderId ? (
        <SlotEditor
          key={key(active.pocket)}
          binderId={binderId}
          pocket={active.pocket}
          filled={activeFilled}
          onClose={close}
        />
      ) : null}
    </CardDragContext.Provider>
  );
}

const key = (p: PocketRef) => `${p.page}:${p.slot}`;

type SlotChange =
  | { type: "move"; from: PocketRef; to: PocketRef }
  | { type: "remove"; at: PocketRef }
  | { type: "put"; slot: FilledSlot };

function applySlotChange(current: FilledSlot[], change: SlotChange): FilledSlot[] {
  switch (change.type) {
    case "move":
      return current.map((s) =>
        samePocket(s, change.from) ? { ...s, ...change.to } : samePocket(s, change.to) ? { ...s, ...change.from } : s,
      );
    case "remove":
      return current.filter((s) => !samePocket(s, change.at));
    case "put":
      return [...current.filter((s) => !samePocket(s, change.slot)), change.slot];
  }
}

type BookMode = "spread" | "single";
interface FlipControls {
  next: () => void;
  prev: () => void;
}

type Notice = { kind: "removed"; filled: FilledSlot } | { kind: "error"; text: string };

const NOTICE_MS = 7000;

/** Bottom message after removing a card (with Undo) or when saving failed. */
function NoticeBar({ notice, onUndo, onDismiss }: { notice: Notice | null; onUndo: (filled: FilledSlot) => void; onDismiss: () => void }) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onDismiss, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {notice && (
        <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm shadow-2xl">
          {notice.kind === "removed" ? (
            <>
              <span className="min-w-0 truncate">Removed {notice.filled.card.display_name}</span>
              <button type="button" onClick={() => onUndo(notice.filled)} className="shrink-0 font-semibold text-accent hover:underline">
                Undo
              </button>
            </>
          ) : (
            <span className="text-danger">{notice.text}</span>
          )}
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 text-muted hover:text-foreground">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The lifted card, following the pointer above everything else. Three layers:
 * position (moved per pointer event), swing (tilts with sideways speed), and
 * the card itself (springs up on lift, pivoting where it was grabbed).
 */
function FloatingCard({
  state,
  floatRef,
  swingRef,
}: {
  state: CardDragState;
  floatRef: (el: HTMLDivElement | null) => void;
  swingRef: (el: HTMLDivElement | null) => void;
}) {
  const removing = state.over === "remove" || state.settling === "remove";
  const origin = `${state.grabX}px ${state.grabY}px`;
  return createPortal(
    <div
      ref={floatRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[70] origin-top-left will-change-transform"
      style={{ width: state.width }}
    >
      <div ref={swingRef} style={{ transformOrigin: origin }}>
        <div data-float-card="" className="card-lift relative overflow-hidden rounded-[4.5%/3.2%]" style={{ transformOrigin: origin }}>
          <div
            className={`transition-[filter,opacity] duration-200 ${removing ? "opacity-75 [filter:grayscale(0.7)_brightness(0.65)]" : ""}`}
          >
            <CardSleeve sleeve={state.filled.sleeve}>
              <CardImage imageUrl={state.filled.card.image_url} imageSource={state.filled.card.image_source} alt="" quality="low" />
            </CardSleeve>
          </div>
          {state.over === "remove" && (
            <span className="absolute inset-x-0 bottom-[8%] mx-auto w-fit rounded-md bg-danger px-2 py-1 text-[11px] font-semibold text-black">
              Release to remove
            </span>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface BookProps {
  pockets: number;
  pageCount: number;
  coverColor: string;
  slots: SlotMap;
  onOpen: OpenPocket;
  editable: boolean;
  page: number;
  onPage: (page: number) => void;
  isDragging: () => boolean;
  registerControls: (mode: BookMode, controls: FlipControls) => void;
}

// ---------------------------------------------------------------------------
// Wide screens: two-page spreads. Spread s shows pages 2s (left) and 2s + 1 (right).
// ---------------------------------------------------------------------------

function SpreadBook({ pockets, pageCount, coverColor, slots, onOpen, editable, page, onPage, isDragging, registerControls }: BookProps) {
  const spreads = Math.ceil(pageCount / 2);
  const current = Math.floor(page / 2);
  const commit = useCallback((spread: number) => onPage(spread * 2), [onPage]);
  const { flip, next, prev, canNext, canPrev, handlers } = usePageFlip(spreads, current, commit, isDragging);
  useEffect(() => registerControls("spread", { next, prev }), [registerControls, next, prev]);

  const pageProps = { pockets, pageCount, slots, onOpen, editable };
  // While turning between spreads a and a+1, the left of a and the right of a+1
  // lie underneath and the sheet carries the right of a / left of a+1.
  const underLeft = flip ? flip.a * 2 : current * 2;
  const underRight = flip ? (flip.a + 1) * 2 + 1 : current * 2 + 1;

  const label = `Pages ${current * 2 + 1}–${Math.min(current * 2 + 2, pageCount)} of ${pageCount}`;

  return (
    <div className="space-y-4">
      <div className="binder-breakout">
        <BookCover color={coverColor}>
          <div
            {...handlers}
            role="group"
            aria-roledescription="binder"
            aria-label={`${label}. Use the arrow keys or drag a page to turn it.`}
            className="relative grid touch-pan-y select-none grid-cols-2 gap-x-7 [-webkit-touch-callout:none] [perspective:2600px]"
          >
            <PageStack side="left" pagesHidden={underLeft} />
            <PageStack side="right" pagesHidden={pageCount - underRight - 1} />
            <BinderPage {...pageProps} index={underLeft} side="left" interactive={!flip} />
            <BinderPage {...pageProps} index={underRight} side="right" interactive={!flip} />
            {flip && <SpreadLeaf flip={flip} {...pageProps} />}
            {flip && <TurnShadow flip={flip} />}
            <Spine layout="center" />
            {!flip && <Preload {...pageProps} pages={[current * 2 - 2, current * 2 - 1, current * 2 + 2, current * 2 + 3]} columns={2} />}
          </div>
        </BookCover>
      </div>
      <BookNav label={label} onPrev={prev} onNext={next} canPrev={canPrev} canNext={canNext} />
    </div>
  );
}

function SpreadLeaf({ flip, ...pageProps }: { flip: Flip } & PageCommon) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 right-0 z-10 w-[calc(50%-14px)] [transform-style:preserve-3d]"
      // Hinged at the middle of the spine, so the sheet lands exactly on the left page.
      style={{ transform: `rotateY(${-180 * flip.t}deg)`, transformOrigin: `-${SPINE_HALF_PX}px 50%` }}
    >
      <div className="absolute inset-0 [backface-visibility:hidden]">
        <BinderPage {...pageProps} index={flip.a * 2 + 1} side="right" interactive={false} />
        <div className="absolute inset-0 rounded-r-lg bg-gradient-to-r from-black/60 to-black/10" style={{ opacity: flip.t }} />
      </div>
      <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
        <BinderPage {...pageProps} index={(flip.a + 1) * 2} side="left" interactive={false} />
        <div className="absolute inset-0 rounded-l-lg bg-gradient-to-l from-black/60 to-black/10" style={{ opacity: 1 - flip.t }} />
      </div>
    </div>
  );
}

/** The lifted sheet darkens the page it is about to cover. */
function TurnShadow({ flip }: { flip: Flip }) {
  const lift = Math.sin(Math.PI * flip.t);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] grid grid-cols-2 gap-x-7">
      <div className="bg-gradient-to-l from-black/50 to-transparent" style={{ opacity: flip.t > 0.5 ? lift : 0 }} />
      <div className="bg-gradient-to-r from-black/50 to-transparent" style={{ opacity: flip.t <= 0.5 ? lift : 0 }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Narrow screens: one page at a time, turning from its left edge.
// ---------------------------------------------------------------------------

function SingleBook({ pockets, pageCount, coverColor, slots, onOpen, editable, page, onPage, isDragging, registerControls }: BookProps) {
  const { flip, next, prev, canNext, canPrev, handlers } = usePageFlip(pageCount, page, onPage, isDragging);
  useEffect(() => registerControls("single", { next, prev }), [registerControls, next, prev]);
  const pageProps = { pockets, pageCount, slots, onOpen, editable };
  const under = flip ? flip.a + 1 : page;
  const label = `Page ${page + 1} of ${pageCount}`;

  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-[600px]">
        <BookCover color={coverColor} single>
          <div
            {...handlers}
            role="group"
            aria-roledescription="binder"
            aria-label={`${label}. Swipe or use the arrow keys to turn the page.`}
            className="relative touch-pan-y select-none overflow-hidden rounded-lg [-webkit-touch-callout:none] [perspective:1800px]"
          >
            <BinderPage {...pageProps} index={under} side="single" interactive={!flip} />
            {flip && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 origin-left [transform-style:preserve-3d]"
                style={{ transform: `rotateY(${-180 * flip.t}deg)` }}
              >
                <div className="absolute inset-0 [backface-visibility:hidden]">
                  <BinderPage {...pageProps} index={flip.a} side="single" interactive={false} />
                  <div className="absolute inset-0 rounded-lg bg-gradient-to-r from-black/50 to-transparent" style={{ opacity: flip.t * 1.5 }} />
                </div>
                <div className="absolute inset-0 rounded-lg bg-[#121419] [backface-visibility:hidden] [transform:rotateY(180deg)]" />
              </div>
            )}
            {!flip && <Preload {...pageProps} pages={[page - 1, page + 1]} columns={1} />}
          </div>
          <Spine layout="edge" />
        </BookCover>
      </div>
      <BookNav label={label} onPrev={prev} onNext={next} canPrev={canPrev} canNext={canNext} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pages and pockets
// ---------------------------------------------------------------------------

interface PageCommon {
  /** False when viewing someone else's binder: no adding, moving or removing. */
  editable: boolean;
  pockets: number;
  pageCount: number;
  slots: SlotMap;
  onOpen: OpenPocket;
}

interface BinderPageProps extends PageCommon {
  index: number;
  side: "left" | "right" | "single";
  interactive: boolean;
}

// Pages darken towards the spine, where they curve into the binding.
const SIDE_SHADE = {
  left: "rounded-l-md rounded-r-sm shadow-[inset_-34px_0_32px_-20px_rgba(0,0,0,0.85),0_2px_4px_rgba(0,0,0,0.5)]",
  right: "rounded-r-md rounded-l-sm shadow-[inset_34px_0_32px_-20px_rgba(0,0,0,0.85),0_2px_4px_rgba(0,0,0,0.5)]",
  single: "rounded-r-md rounded-l-sm shadow-[inset_34px_0_32px_-20px_rgba(0,0,0,0.75),0_2px_4px_rgba(0,0,0,0.5)]",
} as const;

/** One binder page. Memoised: turning re-renders the book on every frame. */
const BinderPage = memo(function BinderPage({ index, side, interactive, editable, pockets, pageCount, slots, onOpen }: BinderPageProps) {
  const exists = index >= 0 && index < pageCount;
  return (
    <section
      aria-label={interactive && exists ? `Page ${index + 1}` : undefined}
      className={`@container relative h-full bg-gradient-to-b from-[#191b20] to-[#111216] px-[5%] pb-2 pt-[5%] ${SIDE_SHADE[side]} ${
        side === "left" ? "pr-[7%]" : side === "right" ? "pl-[7%]" : "pl-[7%]"
      }`}
    >
      {exists ? (
        <>
          <ol className={`grid gap-[2.6cqw] ${pockets === 12 ? "grid-cols-4" : "grid-cols-3"}`}>
            {Array.from({ length: pockets }, (_, slot) => (
              <li key={slot}>
                <Pocket page={index} slot={slot} filled={slots.get(`${index}:${slot}`) ?? null} interactive={interactive} editable={editable} onOpen={onOpen} />
              </li>
            ))}
          </ol>
          <p className="mt-2 text-center text-[11px] text-muted/70">{index + 1}</p>
          <span aria-hidden="true" className="page-light" data-spine={side === "right" || side === "single" ? "left" : "right"} />
        </>
      ) : (
        <div className="aspect-[3/4]" />
      )}
    </section>
  );
});

interface PocketProps {
  page: number;
  slot: number;
  filled: FilledSlot | null;
  interactive: boolean;
  editable: boolean;
  onOpen: OpenPocket;
}

const SLEEVE =
  "relative block w-full rounded-[5%/3.6%] bg-white/[0.035] p-[4%] shadow-[inset_0_1px_4px_rgba(0,0,0,0.6),0_1px_0_rgba(255,255,255,0.04)] ring-1 ring-inset ring-white/10";
const SLEEVE_SHINE = (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(125deg,rgba(255,255,255,0.12)_0%,rgba(255,255,255,0)_32%,rgba(255,255,255,0)_72%,rgba(255,255,255,0.06)_100%)]"
  />
);

function Pocket({ page, slot, filled, interactive, editable, onOpen }: PocketProps) {
  const drag = useCardDragContext();
  const where = `Page ${page + 1}, pocket ${slot + 1}`;
  const open = () => onOpen({ page, slot });
  const here = { page, slot };
  const lifted = drag.state;
  const isSource = interactive && lifted !== null && samePocket(lifted.from, here);
  const isTarget = interactive && lifted !== null && !isSource && samePocket(lifted.over, here);
  // Only pockets you can drop into carry their position for the drag engine.
  const dropProps = interactive && editable ? { "data-pocket": "", "data-page": page, "data-slot": slot } : {};
  const highlight = isTarget ? "ring-2 ring-accent ring-offset-2 ring-offset-[#15171c]" : "";

  if (!filled || isSource) {
    const body = (
      <>
        <span data-card-face="" className="flex aspect-[63/88] w-full items-center justify-center rounded-[4.5%/3.2%] border border-dashed border-white/10 text-muted/60 transition-colors group-hover:border-accent/60 group-hover:text-accent">
          {!isSource && (
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-6 w-6">
              <path fill="currentColor" d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
            </svg>
          )}
        </span>
        {SLEEVE_SHINE}
      </>
    );
    return interactive && editable ? (
      <button
        type="button"
        onClick={open}
        aria-label={isSource ? `${where}: card picked up` : `${where}: empty. Add a card`}
        className={`group ${SLEEVE} ${highlight}`}
        {...dropProps}
      >
        {body}
      </button>
    ) : (
      <div className={SLEEVE}>{body}</div>
    );
  }

  // No foil over the "No image yet" placeholder.
  const foil = filled.card.image_url ? foilFor(filled.card, filled.variant) : "none";
  const variant = filled.variant !== "normal" ? variantLabel(filled.variant) : null;
  const body = (
    <>
      <CardSleeve sleeve={filled.sleeve} cardFace>
        <span className="holo-card block rounded-[4.5%/3.2%] shadow-[0_2px_5px_rgba(0,0,0,0.6)]" data-foil={foil} data-static="">
          <span className="holo-card__inner block">
            <CardImage imageUrl={filled.card.image_url} imageSource={filled.card.image_source} alt="" quality="low" sizes="(min-width: 1024px) 11vw, 30vw" />
            {foil !== "none" && <span aria-hidden="true" className="holo-card__foil" />}
          </span>
        </span>
      </CardSleeve>
      {SLEEVE_SHINE}
      <span className="absolute bottom-[6%] left-[6%] rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
        {filled.condition}
      </span>
    </>
  );

  return interactive ? (
    <button
      type="button"
      onClick={open}
      onPointerDown={editable ? (e) => drag.onPocketPointerDown(e, here, filled) : undefined}
      onContextMenu={editable ? (e) => e.preventDefault() : undefined}
      aria-label={`${where}: ${filled.card.display_name}, ${conditionLabel(filled.condition)}${variant ? `, ${variant}` : ""}. Inspect`}
      className={`${SLEEVE} transition-transform hover:-translate-y-0.5 ${highlight} ${isTarget ? "scale-[0.97]" : ""}`}
      {...dropProps}
    >
      {body}
    </button>
  ) : (
    <div className={SLEEVE}>{body}</div>
  );
}

// ---------------------------------------------------------------------------
// Binder furniture
// ---------------------------------------------------------------------------

/** Width of the leather spine between the two pages of a spread (gap-x-7). */
const SPINE_HALF_PX = 14;

/** Soft leather cover with stitching (styles: .leather in globals.css). */
function BookCover({ color, single = false, children }: { color: string; single?: boolean; children: ReactNode }) {
  const swatch = coverSwatch(color);
  const style = { backgroundColor: swatch, "--cover": swatch } as CSSProperties;
  return (
    <div data-binder-area="" style={style} className={`leather binder-open relative rounded-[22px] p-4 sm:p-7 ${single ? "pl-9 sm:pl-11" : ""}`}>
      <div aria-hidden="true" className="leather-stitch" />
      {children}
    </div>
  );
}

/** The bound spine: a soft fold in the leather between the pages, or down the left edge on phones. */
function Spine({ layout }: { layout: "center" | "edge" }) {
  return (
    <div
      aria-hidden="true"
      className={`binder-spine pointer-events-none absolute w-7 ${
        layout === "center" ? "-inset-y-4 left-1/2 -translate-x-1/2 sm:-inset-y-7" : "inset-y-0 left-1.5 sm:left-2"
      }`}
    />
  );
}

/** The edges of the pages not shown, so the binder looks as thick as it is. */
function PageStack({ side, pagesHidden }: { side: "left" | "right"; pagesHidden: number }) {
  const px = Math.min(10, Math.ceil(Math.max(0, pagesHidden) / 3));
  if (px === 0) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-1 bg-[repeating-linear-gradient(90deg,#4a505c_0_1px,#16181d_1px_2px)] shadow-[0_2px_3px_rgba(0,0,0,0.5)]"
      style={side === "left" ? { width: px, left: -px, borderRadius: "6px 0 0 6px" } : { width: px, right: -px, borderRadius: "0 6px 6px 0" }}
    />
  );
}

/** Neighbouring pages rendered invisibly so their images are loaded before a turn. */
function Preload({ pages, columns, ...pageProps }: PageCommon & { pages: number[]; columns: 1 | 2 }) {
  return (
    <div aria-hidden="true" inert className="pointer-events-none absolute inset-0 -z-10 overflow-hidden opacity-0">
      {pages
        .filter((p) => p >= 0 && p < pageProps.pageCount)
        .map((p) => (
          <div key={p} className={`absolute inset-y-0 left-0 ${columns === 2 ? "w-1/2" : "w-full"}`}>
            <BinderPage {...pageProps} index={p} side="single" interactive={false} />
          </div>
        ))}
    </div>
  );
}

function BookNav({ label, onPrev, onNext, canPrev, canNext }: { label: string; onPrev: () => void; onNext: () => void; canPrev: boolean; canNext: boolean }) {
  const button =
    "rounded-lg border border-border px-4 py-2.5 text-sm transition-colors hover:bg-surface-2 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center justify-between gap-3">
      <button type="button" onClick={onPrev} disabled={!canPrev} className={button}>
        ← Prev
      </button>
      <p aria-live="polite" className="text-sm text-muted">
        {label}
      </p>
      <button type="button" onClick={onNext} disabled={!canNext} className={button}>
        Next →
      </button>
    </div>
  );
}
