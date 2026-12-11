"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { CardImage } from "@/components/cards/card-image";
import { CardSleeve } from "@/components/cards/card-sleeve";
import { foilFor } from "@/lib/cards/foil";
import { MetalBadge } from "@/components/badges/metal-badge";
import { BadgeStar } from "@/components/binders/badge-star";
import { CoverEmblem } from "@/components/binders/cover-emblem";
import { GoalMeter } from "@/components/binders/goal-meter";
import { conditionLabel, coverEtch, coverSwatch, variantLabel } from "@/lib/binders/model";
import type { FilledSlot, PlacedBadge, TargetSlot } from "@/lib/binders/queries";
import { formatEuro, valueOf, versionPrice, type CardPrice } from "@/lib/prices/model";
import { clearSlot, moveBadge, moveCard, putCard } from "../actions";
import {
  FRONT_COVER,
  positionLabel,
  positionOfSpread,
  singleFace,
  spreadCount,
  spreadFace,
  spreadOf,
  type Face,
} from "./book-layout";
import { BinderSearch } from "./binder-search";
import { CardInspector } from "./card-inspector";
import { FillMasterSet } from "./fill-master-set";
import { leafTransform, type Riffle } from "./riffle";
import { SlotEditor, type PocketRef } from "./slot-editor";
import { CardDragContext, samePocket, useCardDrag, useCardDragContext, type CardDragState } from "./use-card-drag";
import { STRIPS, leafPose } from "./turn";
import { usePageFlip, type Flip } from "./use-page-flip";

type SlotMap = ReadonlyMap<string, FilledSlot>;
type TargetMap = ReadonlyMap<string, TargetSlot>;
type OpenPocket = (pocket: PocketRef) => void;

interface BinderBookProps {
  /** The owner's binder id; left out for read-only viewing. */
  binderId?: string;
  pockets: number;
  pageCount: number;
  coverColor: string;
  coverDesign: string;
  name: string;
  slots: FilledSlot[];
  /** Master Set binders: the card each pocket is for. Their pockets are locked to those cards. */
  targets?: TargetSlot[];
  /** Badges on the front cover. */
  badges?: PlacedBadge[];
  /** Cardmarket prices of the cards in (and, for Master Sets, meant for) the pockets. */
  prices?: CardPrice[];
  /** Where to open: -1 the front cover, a 0-based page, or pageCount for the back cover (see book-layout). */
  initialPosition: number;
  /** A pocket to turn to once the binder is there. */
  find?: PocketRef | null;
  /** Someone else's binder the visitor may trade for: its owner and id, for "Ask for this card". */
  tradeWith?: { username: string; binderId: string };
}

interface CoverInfo {
  color: string;
  design: string;
  name: string;
  badges: PlacedBadge[];
  /** The owner can move badges on the cover. */
  onMoveBadge?: (id: string, x: number, y: number) => void;
}

const NO_TARGETS: TargetSlot[] = [];
const NO_BADGES: PlacedBadge[] = [];
const NO_PRICES: CardPrice[] = [];

/**
 * The open binder. Wide screens show a two-page spread that turns around the
 * spine; narrow screens show one page that turns from its left edge. Both are
 * rendered and CSS shows one, so the server HTML matches every screen size.
 */
export function BinderBook({
  binderId,
  pockets,
  pageCount,
  coverColor,
  coverDesign,
  name,
  slots,
  targets = NO_TARGETS,
  badges = NO_BADGES,
  prices = NO_PRICES,
  initialPosition,
  find = null,
  tradeWith,
}: BinderBookProps) {
  const editable = binderId !== undefined;
  const locked = targets.length > 0;
  const [position, setPosition] = useState(() => Math.min(Math.max(initialPosition, FRONT_COVER), pageCount));
  const targetMap = useMemo<TargetMap>(() => new Map(targets.map((t) => [key(t), t])), [targets]);
  const [active, setActive] = useState<{ pocket: PocketRef; mode: "inspect" | "edit" } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [, startTransition] = useTransition();

  // Moves and removals show at once; the server's answer (via refresh) replaces
  // them, and a failed save falls back to the server's slots automatically.
  const [shownSlots, applyChange] = useOptimistic(slots, applySlotChange);
  const bySlot = useMemo<SlotMap>(() => new Map(shownSlots.map((s) => [key(s), s])), [shownSlots]);
  const activeFilled = active ? (bySlot.get(key(active.pocket)) ?? null) : null;

  // Master Set progress follows each change at once. Completing it while the
  // binder is open shows a banner (the star itself comes from the database).
  const complete = locked && shownSlots.length >= targets.length;
  const [completeOnOpen] = useState(complete);

  // What the binder is worth at Cardmarket trend prices, following each change.
  const priceMap = useMemo(() => new Map(prices.map((p) => [p.cardmarket_id, p])), [prices]);
  const worth = useMemo(() => {
    const valueOfSlot = (s: { card: { cardmarket_id: number | null }; variant: string }) =>
      s.card.cardmarket_id === null || s.card.cardmarket_id === undefined
        ? null
        : valueOf(versionPrice(priceMap.get(s.card.cardmarket_id), s.variant));
    let have = 0;
    let unpriced = 0;
    for (const s of shownSlots) {
      const v = valueOfSlot(s);
      if (v === null) unpriced++;
      else have += v;
    }
    let toCollect = 0;
    for (const t of targets) if (!bySlot.has(key(t))) toCollect += valueOfSlot(t) ?? 0;
    return { have, unpriced, toCollect };
  }, [priceMap, shownSlots, targets, bySlot]);
  const [celebrated, setCelebrated] = useState(false);

  // Badge moves show at once and are saved in the background.
  const [badgeMoves, setBadgeMoves] = useState<Record<string, { x: number; y: number }>>({});
  const onMoveBadge = useCallback(
    (id: string, x: number, y: number) => {
      if (!binderId) return;
      setBadgeMoves((m) => ({ ...m, [id]: { x, y } }));
      startTransition(async () => {
        const result = await moveBadge({ binderId, badgeId: id, x, y });
        if (!result.ok) {
          setBadgeMoves((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
          setNotice({ kind: "error", text: result.error });
        }
      });
    },
    [binderId],
  );
  const cover = useMemo<CoverInfo>(
    () => ({
      color: coverColor,
      design: coverDesign,
      name,
      badges: badges.map((b) => ({ ...b, ...badgeMoves[b.id] })),
      onMoveBadge: editable ? onMoveBadge : undefined,
    }),
    [coverColor, coverDesign, name, badges, badgeMoves, editable, onMoveBadge],
  );

  const goTo = useCallback(
    (p: number) => {
      setPosition(p);
      // Keeps the page in the URL (shareable, survives reload) without a server round trip.
      const url = p < 0 ? window.location.pathname : `?page=${p >= pageCount ? "back" : p + 1}`;
      window.history.replaceState(null, "", url);
    },
    [pageCount],
  );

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
  // Finding a card: flip to its page, then light it up.
  const [found, setFound] = useState<string | null>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const showPocket = useCallback((pocket: PocketRef) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mode: BookMode = window.matchMedia(WIDE).matches ? "spread" : "single";
    setFound(null);
    bookRef.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    flipControls.current[mode]?.seek(pocket.page, () => setFound(key(pocket)));
  }, []);
  useEffect(() => {
    if (!found) return;
    const timer = setTimeout(() => setFound(null), FOUND_MS);
    return () => clearTimeout(timer);
  }, [found]);
  // Once per visit: not again on coming back to this page.
  const sought = useRef<PocketRef | null>(null);
  useEffect(() => {
    if (!find || sought.current === find) return;
    const timer = setTimeout(() => {
      sought.current = find;
      showPocket(find);
    }, 800);
    return () => clearTimeout(timer);
  }, [find, showPocket]);
  const missing = useMemo(() => targets.filter((t) => !bySlot.has(key(t))), [targets, bySlot]);

  const turnFromEdge = useCallback((direction: "next" | "prev") => {
    const mode: BookMode = window.matchMedia(WIDE).matches ? "spread" : "single";
    flipControls.current[mode]?.[direction]();
  }, []);

  const { api: dragApi, floatRef, swingRef, isDragging } = useCardDrag({ onDrop: move, onRemove: remove, onEdge: turnFromEdge });

  const shared = { pockets, pageCount, cover, slots: bySlot, targets: targetMap, locked, found, onOpen: openPocket, editable, isDragging, registerControls };

  return (
    <CardDragContext.Provider value={dragApi}>
      <BinderSearch slots={shownSlots} missing={missing} onPick={showPocket} />
      {locked && <GoalMeter have={shownSlots.length} need={targets.length} className={`mx-auto max-w-md ${(editable && !complete) || priceMap.size > 0 ? "mb-2" : "mb-5"}`} />}
      {priceMap.size > 0 && (
        <p className={`mx-auto max-w-md text-center text-xs text-muted ${locked && editable && !complete ? "mb-1" : "mb-5"}`}>
          {locked ? (
            <>
              Collected <span className="text-foreground tabular-nums">{formatEuro(worth.have)}</span>
              {!complete && (
                <>
                  {" "}· to collect <span className="text-foreground tabular-nums">{formatEuro(worth.toCollect)}</span>
                </>
              )}
            </>
          ) : (
            <>
              Worth <span className="text-foreground tabular-nums">{formatEuro(worth.have)}</span>
            </>
          )}{" "}
          at Cardmarket trend prices
          {worth.unpriced > 0 && ` · ${worth.unpriced} ${worth.unpriced === 1 ? "card" : "cards"} without a trend price`}
        </p>
      )}
      {locked && binderId && !complete && <FillMasterSet binderId={binderId} missing={targets.length - shownSlots.length} />}
      {complete && !completeOnOpen && !celebrated && (
        <div role="status" className="mx-auto mb-5 flex max-w-md items-center gap-3 rounded-xl border border-[#c9a227]/50 bg-[#c9a227]/10 px-4 py-3 text-sm">
          <BadgeStar className="h-8 w-8 shrink-0" />
          <p className="min-w-0 flex-1">
            <span className="font-semibold">Master Set complete!</span> You earned a Master Set Star. It&apos;s on the front cover: drag it
            wherever you like.
          </p>
          <button type="button" onClick={() => setCelebrated(true)} aria-label="Dismiss" className="shrink-0 text-muted hover:text-foreground">
            ✕
          </button>
        </div>
      )}
      <div ref={bookRef} className="scroll-my-20">
        <div className="hidden lg:block">
          <SpreadBook {...shared} position={position} onPosition={goTo} />
        </div>
        <div className="lg:hidden">
          <SingleBook {...shared} position={position} onPosition={goTo} />
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        {editable && locked
          ? "Tap a grey card when you have it to add it to your Master Set."
          : editable
            ? "Hold a card to pick it up: drop it on another pocket to move it, or outside the binder to remove it."
            : "Tap or click a card to look at it closely."}
      </p>

      {dragApi.state && <FloatingCard state={dragApi.state} floatRef={floatRef} swingRef={swingRef} />}
      <NoticeBar notice={notice} onUndo={undoRemove} onDismiss={dismissNotice} />

      {active?.mode === "inspect" && activeFilled ? (
        <CardInspector
          filled={activeFilled}
          price={activeFilled.card.cardmarket_id ? (priceMap.get(activeFilled.card.cardmarket_id) ?? null) : null}
          edit={
            editable
              ? {
                  pageCount,
                  pockets,
                  onMove: locked
                    ? undefined
                    : (to) => {
                        setActive(null);
                        move(active.pocket, to);
                      },
                  onEdit: () => setActive({ pocket: active.pocket, mode: "edit" }),
                }
              : undefined
          }
          tradeHref={
            tradeWith
              ? `/trades/new?to=${encodeURIComponent(tradeWith.username)}&want=${encodeURIComponent(`${tradeWith.binderId}:${activeFilled.page}:${activeFilled.slot}`)}`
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
          target={targetMap.get(key(active.pocket)) ?? null}
          onClose={close}
        />
      ) : null}
    </CardDragContext.Provider>
  );
}

/** How long a found card stays lit. */
const FOUND_MS = 9000;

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
  /** Flips to a page. */
  seek: (page: number, onArrive: () => void) => void;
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
  cover: CoverInfo;
  slots: SlotMap;
  targets: TargetMap;
  locked: boolean;
  found: string | null;
  onOpen: OpenPocket;
  editable: boolean;
  position: number;
  onPosition: (position: number) => void;
  isDragging: () => boolean;
  registerControls: (mode: BookMode, controls: FlipControls) => void;
}

const pagesOn = (faces: Face[]) => faces.flatMap((f) => (f.kind === "page" ? [f.index] : []));

// ---------------------------------------------------------------------------
// Wide screens: two-page spreads, from the closed front cover to the closed
// back cover (face numbering: book-layout.ts).
// ---------------------------------------------------------------------------

function SpreadBook({ pockets, pageCount, cover, slots, targets, locked, found, onOpen, editable, position, onPosition, isDragging, registerControls }: BookProps) {
  const spreads = spreadCount(pageCount);
  const last = spreads - 1;
  const current = spreadOf(position, pageCount);
  const commit = useCallback((spread: number) => onPosition(positionOfSpread(spread, pageCount)), [onPosition, pageCount]);
  const wide = useWide();
  const { flip, sheets, turning: pagesTurning, air, head, turnLayer, turnOne, next, prev, seek, riffle, riffleLayer, canNext, canPrev, handlers } =
    usePageFlip(spreads, current, commit, isDragging, true, wide === true);
  // A card held at the binder's edge turns pages, but never closes the binder.
  useEffect(
    () =>
      registerControls("spread", {
        next: () => {
          if (current + 1 < last) turnOne("next");
        },
        prev: () => {
          if (current - 1 > 0) turnOne("prev");
        },
        seek: (page, onArrive) => seek(spreadOf(page, pageCount), onArrive),
      }),
    [registerControls, turnOne, seek, current, last, pageCount],
  );

  const face = (n: number) => spreadFace(n, pageCount);
  const pageProps = { pockets, pageCount, slots, targets, locked, found, onOpen, editable };
  // While turning between spreads a and a+1, the left of a and the right of a+1
  // lie underneath and the sheet carries the right of a / left of a+1.
  // Flipping through several is the same, with many sheets.
  const turning = riffle?.phase === "turning" ? riffle : null;
  const low = flip ? flip.a : (air?.low ?? null);
  const high = flip ? flip.a : (air?.high ?? null);
  const leftNo = low !== null ? low * 2 - 1 : (turning ? Math.min(turning.from, turning.to) : current) * 2 - 1;
  const rightNo = high !== null ? (high + 1) * 2 : (turning ? Math.max(turning.from, turning.to) : current) * 2;
  const still = !flip && riffle?.phase !== "turning";

  // Closed at either end, only the cover's half of the binder is there; it sits
  // centred and slides over as the cover opens or the back closes.
  const closedFront = flip ? flip.a === 0 : current === 0;
  const closedBack = flip ? flip.a === last - 1 : current === last;
  const shift = flip ? (flip.a === 0 ? -(1 - flip.t) : flip.a === last - 1 ? flip.t : 0) : current === 0 ? -1 : current === last ? 1 : 0;

  const shown = pagesOn([face(current * 2 - 1), face(current * 2)]);
  const label =
    current === 0
      ? "Front cover"
      : current === last
        ? "Back cover"
        : shown.length === 2
          ? `Pages ${shown[0] + 1}–${shown[1] + 1} of ${pageCount}`
          : `Page ${(shown[0] ?? 0) + 1} of ${pageCount}`;

  return (
    <div className="space-y-4">
      <div className="binder-breakout">
        <BookCover color={cover.color} clipLeft={closedFront} clipRight={closedBack} shift={shift}>
          <div
            {...handlers}
            role="group"
            aria-roledescription="binder"
            aria-label={`${label}. Use the arrow keys or drag a page to turn it.`}
            className={`relative grid touch-pan-y select-none grid-cols-2 gap-x-3 [-webkit-touch-callout:none] [perspective:4200px] ${air ? "[&>section]:pointer-events-none" : ""}`}
          >
            <PageStack side="left" pagesHidden={Math.min(pageCount, leftNo - 2)} />
            <PageStack side="right" pagesHidden={Math.min(pageCount, pageCount + 1 - rightNo)} />
            <FaceView {...pageProps} face={face(leftNo)} side="left" interactive={still} cover={cover} onActivate={prev} />
            <FaceView {...pageProps} face={face(rightNo)} side="right" interactive={still} cover={cover} onActivate={next} />
            {flip && <SpreadLeaf {...pageProps} flip={flip} front={face(flip.a * 2)} back={face(flip.a * 2 + 1)} cover={cover} />}
            {flip && <TurnShadow flip={flip} />}
            {(flip || (current !== 0 && current !== last)) && <Spine layout="center" />}
            <TurnSheets {...pageProps} ref={turnLayer} sheets={sheets} turning={pagesTurning} layout="spread" cover={cover} />
            {riffle && (
              <RiffleSheets
                {...pageProps}
                ref={riffleLayer}
                riffle={riffle}
                sheets={riffle.turns.map((n) => ({ front: face(n * 2), back: face(n * 2 + 1) }))}
                cover={cover}
              />
            )}
            {still && (
              <Preload
                {...pageProps}
                pages={pagesOn([-4, -3, -2, 1, 2, 3, 4].map((n) => face(head * 2 + n)))}
                columns={2}
              />
            )}
          </div>
        </BookCover>
      </div>
      <BookNav label={label} onPrev={prev} onNext={next} canPrev={canPrev} canNext={canNext} />
    </div>
  );
}

/** How thick a turning cover board and page sleeve are, in px. */
const BOARD_PX = 8;
const SHEET_PX = 2;

/**
 * The sheet being turned: a page sleeve, or a cover board when opening or
 * closing the binder. It has two faces with its thickness between them and
 * an edge you see as it stands up, and is lit by its angle: brightest lying
 * flat, darkest standing on edge, with a sheen sliding across as it moves.
 */
function SpreadLeaf({ flip, front, back, cover, ...pageProps }: { flip: Flip; front: Face; back: Face; cover: CoverInfo } & PageCommon) {
  const board = front.kind !== "page" && back.kind !== "page";
  const half = (board ? BOARD_PX : SHEET_PX) / 2;
  // Light falls from above: a face gets darker the further it turns from lying flat.
  const frontShade = 0.62 * (1 - Math.cos(Math.PI * Math.min(flip.t, 0.5)));
  const backShade = 0.62 * (1 - Math.cos(Math.PI * Math.min(1 - flip.t, 0.5)));
  const moving = Math.sin(Math.PI * flip.t);
  // Cover boards reach past the page to the binder's edges (PANEL_INSET).
  const out = board ? PAGE_TO_EDGE_PX : 0;
  const edgeStyle = (kind: "right" | "top" | "bottom"): CSSProperties =>
    kind === "right"
      ? { top: board ? -out + 22 : 0, bottom: board ? -out + 22 : 0, right: -out - half, width: half * 2, transform: "rotateY(90deg)" }
      : {
          left: -SPINE_HALF_PX,
          right: -out + 22,
          height: half * 2,
          top: kind === "top" ? -out - half : undefined,
          bottom: kind === "bottom" ? -out - half : undefined,
          transform: "rotateX(90deg)",
        };

  return (
    <div
      aria-hidden="true"
      style={{ transform: `rotateY(${-180 * flip.t}deg)`, transformOrigin: `-${SPINE_HALF_PX}px 50%`, width: `calc(50% - ${SPINE_HALF_PX}px)` }}
      // Hinged at the middle of the spine, so the sheet lands exactly on the left page.
      className="pointer-events-none absolute inset-y-0 right-0 z-10 [transform-style:preserve-3d]"
    >
      <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: `translateZ(${half}px)` }}>
        <FaceView {...pageProps} face={front} side="right" interactive={false} cover={cover} />
        <LeafLight side="right" board={board} shade={frontShade} sheen={moving} t={flip.t} />
      </div>
      <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: `rotateY(180deg) translateZ(${half}px)` }}>
        <FaceView {...pageProps} face={back} side="left" interactive={false} cover={cover} />
        <LeafLight side="left" board={board} shade={backShade} sheen={moving} t={1 - flip.t} />
      </div>
      <div className="leaf-edge" data-kind={board ? "board" : "sheet"} style={edgeStyle("right")} />
      {board && (
        <>
          <div className="leaf-edge" data-kind="board" style={edgeStyle("top")} />
          <div className="leaf-edge" data-kind="board" style={edgeStyle("bottom")} />
        </>
      )}
    </div>
  );
}

/** Pages turned by hand, and the neighbouring sheets ready behind the still pages. */
function TurnSheets({
  ref,
  sheets,
  turning,
  ...sheetProps
}: PageCommon & { ref: Ref<HTMLDivElement>; sheets: { a: number; at: 0 | 1 }[]; turning: boolean; layout: "spread" | "single"; cover: CoverInfo }) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      inert
      className={`pointer-events-none absolute inset-0 [transform-style:preserve-3d] ${turning ? "z-10" : "-z-10"}`}
    >
      {sheets.map(({ a, at }) => (
        <TurnSheet key={a} {...sheetProps} a={a} at={at} />
      ))}
    </div>
  );
}

/**
 * A sheet to turn by hand, between units a and a + 1: strips hinged to each
 * other, so that it bends. Moved by poseTurn and animateTurn. Memoised: it
 * takes a page per strip and side.
 */
const TurnSheet = memo(function TurnSheet({
  a,
  at,
  layout,
  cover,
  ...pageProps
}: PageCommon & { a: number; /** Where it lies when still. */ at: 0 | 1; layout: "spread" | "single"; cover: CoverInfo }) {
  const spread = layout === "spread";
  const front = spread ? spreadFace(a * 2, pageProps.pageCount) : singleFace(a, pageProps.pageCount);
  const back = spread ? spreadFace(a * 2 + 1, pageProps.pageCount) : null;
  // On narrow screens covers turn as well, and those don't bend.
  const strips = front.kind === "page" ? STRIPS : 1;
  /** A face's slice of the page it's on; slices overlap a hair, so no gaps show. */
  const slice = (n: number): CSSProperties => ({
    left: `${-n * 100}%`,
    width: `${strips * 100}%`,
    clipPath: `inset(0 calc(${((strips - 1 - n) * 100) / strips}% - 0.6px) 0 calc(${(n * 100) / strips}% - 0.6px))`,
  });
  const strip = (k: number): ReactNode => (
    <div
      data-joint={k > 0 ? "" : undefined}
      className="absolute inset-y-0 origin-left [transform-style:preserve-3d]"
      style={k > 0 ? { left: "100%", width: "100%" } : { left: 0, width: `${100 / strips}%` }}
    >
      <div className="absolute inset-0 [backface-visibility:hidden]">
        <div className="absolute inset-y-0" style={slice(k)}>
          <FaceView {...pageProps} face={front} side={back ? "right" : "single"} interactive={false} cover={cover} />
          <div data-shade={k} className="absolute inset-0 z-[2] bg-black opacity-0" />
        </div>
      </div>
      <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
        <div className="absolute inset-y-0 rounded-lg bg-[#121419]" style={slice(strips - 1 - k)}>
          {back && <FaceView {...pageProps} face={back} side="left" interactive={false} cover={cover} />}
          <div data-shade={k} className="absolute inset-0 z-[2] bg-black opacity-0" />
        </div>
      </div>
      {k + 1 < strips && strip(k + 1)}
    </div>
  );
  return (
    <div
      data-leaf={a}
      className="absolute inset-y-0 right-0 will-change-transform [transform-style:preserve-3d]"
      style={{
        transform: leafPose(a, at),
        // Hinged at the middle of the spine, so it lands exactly on the left page.
        ...(spread ? { width: `calc(50% - ${SPINE_HALF_PX}px)`, transformOrigin: `-${SPINE_HALF_PX}px 50%` } : { width: "100%", transformOrigin: "0 50%" }),
      }}
    >
      {strip(0)}
    </div>
  );
});

const WIDE = "(min-width: 1024px)";

function onWideChange(notify: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

/** Whether the two-page spread is the book showing; null on the server. */
function useWide(): boolean | null {
  return useSyncExternalStore<boolean | null>(onWideChange, () => window.matchMedia(WIDE).matches, () => null);
}

/** The sheets of a run of page turns; moved by animateRiffle. */
function RiffleSheets({
  ref,
  riffle,
  sheets,
  cover,
  ...pageProps
}: PageCommon & { ref: Ref<HTMLDivElement>; riffle: Riffle; sheets: { front: Face; back: Face | null }[]; cover: CoverInfo }) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      inert
      className="pointer-events-none absolute inset-0 z-10 [transform-style:preserve-3d]"
      style={{ visibility: riffle.phase === "ready" ? "hidden" : undefined }}
    >
      {sheets.map(({ front, back }, i) => (
        <div
          key={riffle.turns[i]}
          data-leaf=""
          className="absolute inset-y-0 right-0 will-change-transform [transform-style:preserve-3d]"
          style={{
            transform: leafTransform(i, riffle, riffle.phase === "landed"),
            ...(back ? { width: `calc(50% - ${SPINE_HALF_PX}px)`, transformOrigin: `-${SPINE_HALF_PX}px 50%` } : { width: "100%", transformOrigin: "0 50%" }),
          }}
        >
          <div className="absolute inset-0 [backface-visibility:hidden]">
            <FaceView {...pageProps} face={front} side={back ? "right" : "single"} interactive={false} cover={cover} />
            <div data-shade="" className="absolute inset-0 z-[2] rounded-md bg-black opacity-0" />
          </div>
          <div className="absolute inset-0 rounded-lg bg-[#121419] [backface-visibility:hidden] [transform:rotateY(180deg)]">
            {back && <FaceView {...pageProps} face={back} side="left" interactive={false} cover={cover} />}
            <div data-shade="" className="absolute inset-0 z-[2] rounded-md bg-black opacity-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Shade and a sliding sheen over one face of the turning sheet. */
function LeafLight({ side, board, shade, sheen, t }: { side: "left" | "right"; board: boolean; shade: number; sheen: number; t: number }) {
  // Darker towards the spine, where the sheet is still bent into the binding.
  const toSpine = side === "right" ? "to left" : "to right";
  return (
    <div
      className={`pointer-events-none absolute z-[2] ${board ? PANEL_ROUND[side] : side === "right" ? "rounded-r-md rounded-l-sm" : "rounded-l-md rounded-r-sm"}`}
      style={{
        inset: board ? PANEL_INSET[side] : 0,
        backgroundImage: `linear-gradient(${side === "right" ? 100 : 80}deg, transparent 35%, rgb(255 255 255 / ${(0.14 * sheen).toFixed(3)}) 47%, transparent 59%), linear-gradient(${toSpine}, rgb(0 0 0 / ${(shade * 0.75).toFixed(3)}), rgb(0 0 0 / ${Math.min(0.85, shade * 1.15).toFixed(3)}))`,
        backgroundSize: "300% 100%, 100% 100%",
        backgroundPosition: `${(side === "right" ? 1 - t * 2 : t * 2) * 100}% 0, 0 0`,
      }}
    />
  );
}

/**
 * The shadow the lifted sheet casts on the page it is moving over: a soft
 * band just past its free edge (light from above, a little behind), which
 * widens as the sheet rises, and a faint dimming of the whole page.
 */
function TurnShadow({ flip }: { flip: Flip }) {
  const reach = Math.cos(Math.PI * flip.t); // where the free edge is: 1 = right edge, -1 = left edge
  const lift = Math.sin(Math.PI * flip.t);
  const overRight = reach >= 0;
  const edge = Math.abs(reach) * 100;
  const band = 4 + lift * 16;
  const cast = (
    <div
      className="absolute inset-y-0"
      style={{
        [overRight ? "left" : "right"]: `${Math.max(0, edge - 2)}%`,
        width: `${band}%`,
        background: `linear-gradient(${overRight ? "to right" : "to left"}, rgb(0 0 0 / ${(0.55 * lift).toFixed(3)}), transparent)`,
      }}
    />
  );
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] grid grid-cols-2" style={{ columnGap: SPINE_HALF_PX * 2 }}>
      <div className="relative overflow-hidden" style={{ background: `rgb(0 0 0 / ${overRight ? 0 : (0.18 * lift).toFixed(3)})` }}>
        {!overRight && cast}
      </div>
      <div className="relative overflow-hidden" style={{ background: `rgb(0 0 0 / ${overRight ? (0.18 * lift).toFixed(3) : 0})` }}>
        {overRight && cast}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Narrow screens: one face at a time (front cover, pages, back cover), turning
// from its left edge.
// ---------------------------------------------------------------------------

function SingleBook({ pockets, pageCount, cover, slots, targets, locked, found, onOpen, editable, position, onPosition, isDragging, registerControls }: BookProps) {
  const units = pageCount + 2;
  const unit = position + 1;
  const commit = useCallback((u: number) => onPosition(u - 1), [onPosition]);
  const wide = useWide();
  const { flip, sheets, turning: pagesTurning, air, head, turnLayer, turnOne, next, prev, seek, riffle, riffleLayer, canNext, canPrev, handlers } =
    usePageFlip(units, unit, commit, isDragging, false, wide === false);
  useEffect(
    () =>
      registerControls("single", {
        next: () => {
          if (unit + 1 < units - 1) turnOne("next");
        },
        prev: () => {
          if (unit - 1 > 0) turnOne("prev");
        },
        seek: (page, onArrive) => seek(page + 1, onArrive),
      }),
    [registerControls, turnOne, seek, unit, units],
  );
  const pageProps = { pockets, pageCount, slots, targets, locked, found, onOpen, editable };
  const turning = riffle?.phase === "turning" ? riffle : null;
  const high = flip ? flip.a : (air?.high ?? null);
  const still = !flip && riffle?.phase !== "turning";
  const under = singleFace(high !== null ? high + 1 : turning ? Math.max(turning.from, turning.to) : unit, pageCount);
  const label = positionLabel(position, pageCount);

  return (
    <div className="space-y-4">
      <div className="binder-single">
        <BookCover color={cover.color} single>
          <div
            {...handlers}
            role="group"
            aria-roledescription="binder"
            aria-label={`${label}. Swipe or use the arrow keys to turn the page.`}
            className={`relative touch-pan-y select-none overflow-hidden rounded-lg [-webkit-touch-callout:none] [perspective:1800px] ${air ? "[&>section]:pointer-events-none" : ""}`}
          >
            <FaceView
              {...pageProps}
              face={under}
              side="single"
              interactive={still}
              cover={cover}
              onActivate={under.kind === "back" ? prev : next}
            />
            {flip && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 origin-left [transform-style:preserve-3d]"
                style={{ transform: `rotateY(${-180 * flip.t}deg)` }}
              >
                <div className="absolute inset-0 [backface-visibility:hidden]">
                  <FaceView {...pageProps} face={singleFace(flip.a, pageCount)} side="single" interactive={false} cover={cover} />
                  <div className="absolute inset-0 rounded-lg bg-gradient-to-r from-black/50 to-transparent" style={{ opacity: flip.t * 1.5 }} />
                </div>
                <div className="absolute inset-0 rounded-lg bg-[#121419] [backface-visibility:hidden] [transform:rotateY(180deg)]" />
              </div>
            )}
            <TurnSheets {...pageProps} ref={turnLayer} sheets={sheets} turning={pagesTurning} layout="single" cover={cover} />
            {riffle && (
              <RiffleSheets {...pageProps} ref={riffleLayer} riffle={riffle} sheets={riffle.turns.map((n) => ({ front: singleFace(n, pageCount), back: null }))} cover={cover} />
            )}
            {still && <Preload {...pageProps} pages={pagesOn([-2, -1, 1, 2].map((n) => singleFace(head + n, pageCount)))} columns={1} />}
          </div>
          <Spine layout="edge" />
        </BookCover>
      </div>
      <BookNav label={label} onPrev={prev} onNext={next} canPrev={canPrev} canNext={canNext} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Covers
// ---------------------------------------------------------------------------

type Side = "left" | "right" | "single";

/** One side of the open binder: a page, a cover, the inside of a cover, or nothing. */
function FaceView({
  face,
  side,
  interactive,
  cover,
  onActivate,
  ...pageProps
}: PageCommon & { face: Face; side: Side; interactive: boolean; cover: CoverInfo; onActivate?: () => void }) {
  if (face.kind === "page") return <BinderPage {...pageProps} index={face.index} side={side} interactive={interactive} />;
  return (
    <div className="relative">
      <PageGhost pockets={pageProps.pockets} side={side} />
      {face.kind !== "none" && <CoverPanel kind={face.kind} side={side} cover={cover} onActivate={interactive ? onActivate : undefined} />}
    </div>
  );
}

/** Takes up exactly the room of a page, so covers are as big as pages. */
function PageGhost({ pockets, side }: { pockets: number; side: Side }) {
  return (
    <div aria-hidden="true" className={`invisible @container px-[5%] pb-2 pt-[5%] ${side === "left" ? "pr-[7%]" : "pl-[7%]"}`}>
      <div className={`grid gap-[2.6cqw] ${pockets === 12 ? "grid-cols-4" : "grid-cols-3"}`}>
        {Array.from({ length: pockets }, (_, i) => (
          <span key={i} className="block p-[4%]">
            <span className="block aspect-[63/88]" />
          </span>
        ))}
      </div>
      <p className="mt-2 text-[11px]">&nbsp;</p>
    </div>
  );
}

// On wide screens a cover reaches past the page to the binder's outer edges
// (the p-7 padding) and to the middle of the spine.
const PANEL_INSET: Record<Side, string> = {
  left: "-28px -6px -28px -28px",
  right: "-28px -28px -28px -6px",
  single: "0",
};
const PANEL_ROUND: Record<Side, string> = {
  left: "rounded-l-[22px] rounded-r-md",
  right: "rounded-r-[22px] rounded-l-md",
  single: "rounded-lg",
};

/** The leather of a cover: the front with its etched design and name, the plain back, or the inside. */
function CoverPanel({ kind, side, cover, onActivate }: { kind: "front" | "back" | "lining"; side: Side; cover: CoverInfo; onActivate?: () => void }) {
  const swatch = coverSwatch(cover.color);
  const style = {
    inset: PANEL_INSET[side],
    backgroundColor: kind === "lining" ? `color-mix(in srgb, ${swatch} 80%, black)` : swatch,
    "--cover": swatch,
    "--etch": coverEtch(cover.color),
  } as CSSProperties;
  return (
    <div style={style} className={`leather absolute z-[1] ${PANEL_ROUND[side]}`}>
      {/* On phones the binder's own stitching already runs around the cover. */}
      {side !== "single" && <div aria-hidden="true" className="leather-stitch" />}
      {kind === "front" && cover.badges.length > 0 && (
        <CoverBadges badges={cover.badges} onMove={onActivate ? cover.onMoveBadge : undefined} />
      )}
      {kind === "front" && (
        <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center gap-[6%] px-[14%] text-center">
          <CoverEmblem design={cover.design} className="w-[46%]" />
          <p className="cover-etch-text line-clamp-2 text-[clamp(11px,1.4vw,17px)] font-semibold uppercase tracking-[0.22em]">{cover.name}</p>
        </div>
      )}
      {kind === "back" && <CoverEmblem design={cover.design} className="absolute bottom-[9%] left-1/2 w-[15%] -translate-x-1/2 opacity-80" />}
      {kind !== "lining" && side !== "single" && (
        <div aria-hidden="true" className={`binder-spine absolute inset-y-0 w-1.5 ${side === "right" ? "left-0" : "right-0"}`} />
      )}
      {onActivate && (
        <button
          type="button"
          onClick={onActivate}
          className="absolute inset-0 cursor-pointer rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-focus"
        >
          <span className="sr-only">{kind === "back" ? "Open the binder at the last page" : "Open the binder"}</span>
        </button>
      )}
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
  /** Master Set binders: the card each pocket is for. */
  targets: TargetMap;
  /** Master Set binder: cards stay in their pockets (no moving). */
  locked: boolean;
  /** The pocket of a card that was searched for, to light up. */
  found: string | null;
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
const BinderPage = memo(function BinderPage({ index, side, interactive, editable, pockets, pageCount, slots, targets, locked, found, onOpen }: BinderPageProps) {
  const exists = index >= 0 && index < pageCount;
  const spotlight = interactive && found !== null;
  return (
    <section
      aria-label={interactive && exists ? `Page ${index + 1}` : undefined}
      className={`@container relative h-full bg-gradient-to-b from-[#191b20] to-[#111216] px-[5%] pb-2 pt-[5%] ${SIDE_SHADE[side]} ${
        side === "left" ? "pr-[7%]" : side === "right" ? "pl-[7%]" : "pl-[7%]"
      }`}
    >
      {exists ? (
        <>
          <ol className={`binder-pockets grid gap-[2.6cqw] ${pockets === 12 ? "grid-cols-4" : "grid-cols-3"}`}>
            {Array.from({ length: pockets }, (_, slot) => (
              <li key={slot} data-found={spotlight && found === `${index}:${slot}` ? "" : undefined}>
                <Pocket
                  page={index}
                  slot={slot}
                  filled={slots.get(`${index}:${slot}`) ?? null}
                  target={targets.get(`${index}:${slot}`) ?? null}
                  interactive={interactive}
                  editable={editable}
                  locked={locked}
                  onOpen={onOpen}
                />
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
  /** Master Set binders: the card this pocket is for, shown in grey until it's filled. */
  target: TargetSlot | null;
  interactive: boolean;
  editable: boolean;
  locked: boolean;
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

function Pocket({ page, slot, filled, target, interactive, editable, locked, onOpen }: PocketProps) {
  const drag = useCardDragContext();
  const where = `Page ${page + 1}, pocket ${slot + 1}`;
  const open = () => onOpen({ page, slot });
  const here = { page, slot };
  const lifted = drag.state;
  const isSource = interactive && lifted !== null && samePocket(lifted.from, here);
  const isTarget = interactive && lifted !== null && !isSource && samePocket(lifted.over, here);
  // Only pockets you can drop into carry their position for the drag engine.
  const dropProps = interactive && editable && !locked ? { "data-pocket": "", "data-page": page, "data-slot": slot } : {};
  const highlight = isTarget ? "ring-2 ring-accent ring-offset-2 ring-offset-[#15171c]" : "";

  if (!filled && target) {
    const version = target.variant !== "normal" ? variantLabel(target.variant) : null;
    const body = (
      <>
        <span data-card-face="" className="block rounded-[4.5%/3.2%] opacity-45 grayscale transition-[filter,opacity] duration-300 group-hover:opacity-70">
          <CardImage imageUrl={target.card.image_url} imageSource={target.card.image_source} alt="" quality="low" sizes="(min-width: 1024px) 11vw, 30vw" />
        </span>
        {version && (
          <span className="absolute bottom-[6%] left-[6%] rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white/80">{version}</span>
        )}
        {SLEEVE_SHINE}
      </>
    );
    const label = `${where}: ${target.card.display_name}${version ? `, ${version}` : ""}, not collected yet`;
    return interactive && editable ? (
      <button type="button" onClick={open} aria-label={`${label}. Add it`} className={`group ${SLEEVE}`}>
        {body}
      </button>
    ) : (
      <div role="img" aria-label={label} className={SLEEVE}>
        {body}
      </div>
    );
  }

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
      onPointerDown={editable && !locked ? (e) => drag.onPocketPointerDown(e, here, filled) : undefined}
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

const clampBadge = (n: number) => Math.min(0.94, Math.max(0.06, n));
const BADGE_STEP = 0.02;

/**
 * Badges on the front cover. The owner drags them (or focuses one and uses the
 * arrow keys); each move is saved when it ends.
 */
function CoverBadges({ badges, onMove }: { badges: PlacedBadge[]; onMove?: (id: string, x: number, y: number) => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);

  function pointAt(e: { clientX: number; clientY: number }) {
    const r = layer.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    return { x: clampBadge((e.clientX - r.left) / r.width), y: clampBadge((e.clientY - r.top) / r.height) };
  }

  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 z-[3]">
      {badges.map((b) => {
        const at = drag?.id === b.id ? drag : b;
        const place = "absolute w-[13%] max-w-16 -translate-x-1/2 -translate-y-1/2";
        const style = { left: `${at.x * 100}%`, top: `${at.y * 100}%` };
        if (!onMove) {
          return (
            <span key={b.id} role="img" aria-label="Master Set Star" className={place} style={style}>
              <MetalBadge set={b.set} className="block w-full" />
            </span>
          );
        }
        return (
          <button
            key={b.id}
            type="button"
            aria-label="Master Set Star. Drag it, or use the arrow keys, to move it on the cover."
            style={style}
            className={`${place} pointer-events-auto cursor-grab touch-none rounded-full active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
              drag?.id === b.id ? "scale-110" : "transition-transform hover:scale-105"
            }`}
            onPointerDown={(e) => {
              // The star, not a page turn.
              e.stopPropagation();
              setDrag({ id: b.id, x: b.x, y: b.y });
              try {
                // Keep following the pointer if it slips off the star.
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // The pointer is already gone; pointerup/cancel end the drag.
              }
            }}
            onPointerMove={(e) => {
              if (drag?.id !== b.id) return;
              const p = pointAt(e);
              if (p) setDrag({ id: b.id, ...p });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              if (drag?.id !== b.id) return;
              setDrag(null);
              if (drag.x !== b.x || drag.y !== b.y) onMove(b.id, drag.x, drag.y);
            }}
            onPointerCancel={() => setDrag(null)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              const dx = e.key === "ArrowLeft" ? -BADGE_STEP : e.key === "ArrowRight" ? BADGE_STEP : 0;
              const dy = e.key === "ArrowUp" ? -BADGE_STEP : e.key === "ArrowDown" ? BADGE_STEP : 0;
              if (!dx && !dy) return;
              // Arrow keys move the star here, not the binder's pages.
              e.preventDefault();
              e.stopPropagation();
              onMove(b.id, clampBadge(b.x + dx), clampBadge(b.y + dy));
            }}
          >
            <MetalBadge set={b.set} className="pointer-events-none block w-full" />
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Binder furniture
// ---------------------------------------------------------------------------

/** Half the width of the fold between the two pages of a spread (gap-x-3). */
const SPINE_HALF_PX = 6;
/** From a page to the binder's outer edge on wide screens (the p-7 padding). */
const PAGE_TO_EDGE_PX = 28;

/**
 * The open binder's leather (styles: .leather in globals.css). Closed at the
 * front or back, half of it is clipped away and the whole binder shifted by
 * `shift` quarters of its width, so the closed binder sits centred.
 */
function BookCover({
  color,
  single = false,
  clipLeft = false,
  clipRight = false,
  shift = 0,
  children,
}: {
  color: string;
  single?: boolean;
  clipLeft?: boolean;
  clipRight?: boolean;
  shift?: number;
  children: ReactNode;
}) {
  const swatch = coverSwatch(color);
  const style = { "--cover": swatch, "--etch": coverEtch(color), transform: shift ? `translateX(${shift * 25}%)` : undefined } as CSSProperties;
  const clip = clipLeft || clipRight ? `inset(-60px ${clipRight ? "50%" : "-60px"} -60px ${clipLeft ? "50%" : "-60px"})` : undefined;
  return (
    <div data-binder-area="" style={style} className={`relative p-4 sm:p-7 ${single ? "pl-9 sm:pl-11" : ""}`}>
      <div
        aria-hidden="true"
        data-closed={clipLeft || clipRight ? "" : undefined}
        style={{ backgroundColor: swatch, clipPath: clip }}
        className="leather binder-open pointer-events-none absolute inset-0 rounded-[22px]"
      >
        <div className="leather-stitch" />
      </div>
      {children}
    </div>
  );
}

/** The bound spine: a soft fold in the leather between the pages, or down the left edge on phones. */
function Spine({ layout }: { layout: "center" | "edge" }) {
  return (
    <div
      aria-hidden="true"
      className={`binder-spine pointer-events-none absolute ${
        layout === "center" ? "-inset-y-4 left-1/2 w-3 -translate-x-1/2 sm:-inset-y-7" : "inset-y-0 left-1.5 w-7 sm:left-2"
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
