"use client";

import { memo, useCallback, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CardImage } from "@/components/cards/card-image";
import { foilFor } from "@/lib/cards/foil";
import { conditionLabel, coverSwatch, variantLabel } from "@/lib/binders/model";
import type { FilledSlot } from "@/lib/binders/queries";
import { CardInspector } from "./card-inspector";
import { SlotEditor, type PocketRef } from "./slot-editor";
import { usePageFlip, type Flip } from "./use-page-flip";

type SlotMap = ReadonlyMap<string, FilledSlot>;
type OpenPocket = (pocket: PocketRef) => void;

interface BinderBookProps {
  binderId: string;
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
  const [page, setPage] = useState(() => Math.min(Math.max(initialPage, 0), pageCount - 1));
  const [active, setActive] = useState<{ pocket: PocketRef; mode: "inspect" | "edit" } | null>(null);

  const bySlot = useMemo<SlotMap>(() => new Map(slots.map((s) => [`${s.page}:${s.slot}`, s])), [slots]);
  const activeFilled = active ? (bySlot.get(`${active.pocket.page}:${active.pocket.slot}`) ?? null) : null;

  const goToPage = useCallback((p: number) => {
    setPage(p);
    // Keeps the page in the URL (shareable, survives reload) without a server round trip.
    window.history.replaceState(null, "", `?page=${p + 1}`);
  }, []);

  const openPocket = useCallback<OpenPocket>(
    (pocket) => setActive({ pocket, mode: bySlot.has(`${pocket.page}:${pocket.slot}`) ? "inspect" : "edit" }),
    [bySlot],
  );
  const close = useCallback(() => setActive(null), []);

  const shared = { pockets, pageCount, coverColor, slots: bySlot, onOpen: openPocket };

  return (
    <>
      <div className="hidden lg:block">
        <SpreadBook {...shared} page={page} onPage={goToPage} />
      </div>
      <div className="lg:hidden">
        <SingleBook {...shared} page={page} onPage={goToPage} />
      </div>

      {active?.mode === "inspect" && activeFilled ? (
        <CardInspector
          filled={activeFilled}
          onEdit={() => setActive({ pocket: active.pocket, mode: "edit" })}
          onClose={close}
        />
      ) : active ? (
        <SlotEditor
          key={`${active.pocket.page}:${active.pocket.slot}`}
          binderId={binderId}
          pocket={active.pocket}
          filled={activeFilled}
          onClose={close}
        />
      ) : null}
    </>
  );
}

interface BookProps {
  pockets: number;
  pageCount: number;
  coverColor: string;
  slots: SlotMap;
  onOpen: OpenPocket;
  page: number;
  onPage: (page: number) => void;
}

// ---------------------------------------------------------------------------
// Wide screens: two-page spreads. Spread s shows pages 2s (left) and 2s + 1 (right).
// ---------------------------------------------------------------------------

function SpreadBook({ pockets, pageCount, coverColor, slots, onOpen, page, onPage }: BookProps) {
  const spreads = Math.ceil(pageCount / 2);
  const current = Math.floor(page / 2);
  const commit = useCallback((spread: number) => onPage(spread * 2), [onPage]);
  const { flip, next, prev, canNext, canPrev, handlers } = usePageFlip(spreads, current, commit);

  const pageProps = { pockets, pageCount, slots, onOpen };
  // While turning between spreads a and a+1, the left of a and the right of a+1
  // lie underneath and the sheet carries the right of a / left of a+1.
  const underLeft = flip ? flip.a * 2 : current * 2;
  const underRight = flip ? (flip.a + 1) * 2 + 1 : current * 2 + 1;

  const label = `Pages ${current * 2 + 1}–${Math.min(current * 2 + 2, pageCount)} of ${pageCount}`;

  return (
    <div className="space-y-4">
      <div className="mx-auto" style={{ maxWidth: bookMaxWidth(pockets, 2) }}>
        <BookCover color={coverColor}>
          <div
            {...handlers}
            role="group"
            aria-roledescription="binder"
            aria-label={`${label}. Use the arrow keys or drag a page to turn it.`}
            className="relative grid touch-pan-y select-none grid-cols-2 [perspective:2600px]"
          >
            <PageStack side="left" pagesHidden={underLeft} />
            <PageStack side="right" pagesHidden={pageCount - underRight - 1} />
            <BinderPage {...pageProps} index={underLeft} side="left" interactive={!flip} />
            <BinderPage {...pageProps} index={underRight} side="right" interactive={!flip} />
            {flip && <SpreadLeaf flip={flip} {...pageProps} />}
            {flip && <TurnShadow flip={flip} />}
            <Rings layout="spine" />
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
      className="pointer-events-none absolute inset-y-0 right-0 z-10 w-1/2 origin-left [transform-style:preserve-3d]"
      style={{ transform: `rotateY(${-180 * flip.t}deg)` }}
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
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] grid grid-cols-2">
      <div className="bg-gradient-to-l from-black/50 to-transparent" style={{ opacity: flip.t > 0.5 ? lift : 0 }} />
      <div className="bg-gradient-to-r from-black/50 to-transparent" style={{ opacity: flip.t <= 0.5 ? lift : 0 }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Narrow screens: one page at a time, turning from its left edge.
// ---------------------------------------------------------------------------

function SingleBook({ pockets, pageCount, coverColor, slots, onOpen, page, onPage }: BookProps) {
  const { flip, next, prev, canNext, canPrev, handlers } = usePageFlip(pageCount, page, onPage);
  const pageProps = { pockets, pageCount, slots, onOpen };
  const under = flip ? flip.a + 1 : page;
  const label = `Page ${page + 1} of ${pageCount}`;

  return (
    <div className="space-y-4">
      <div className="mx-auto" style={{ maxWidth: bookMaxWidth(pockets, 1) }}>
        <BookCover color={coverColor} single>
          <div
            {...handlers}
            role="group"
            aria-roledescription="binder"
            aria-label={`${label}. Swipe or use the arrow keys to turn the page.`}
            className="relative touch-pan-y select-none overflow-hidden rounded-lg [perspective:1800px]"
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
          <Rings layout="edge" />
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

const SIDE_SHADE = {
  left: "rounded-l-lg shadow-[inset_-22px_0_28px_-14px_rgba(0,0,0,0.75)]",
  right: "rounded-r-lg shadow-[inset_22px_0_28px_-14px_rgba(0,0,0,0.75)]",
  single: "rounded-lg shadow-[inset_22px_0_28px_-14px_rgba(0,0,0,0.6)]",
} as const;

/** One binder page. Memoised: turning re-renders the book on every frame. */
const BinderPage = memo(function BinderPage({ index, side, interactive, pockets, pageCount, slots, onOpen }: BinderPageProps) {
  const exists = index >= 0 && index < pageCount;
  return (
    <section
      aria-label={interactive && exists ? `Page ${index + 1}` : undefined}
      className={`relative h-full bg-gradient-to-b from-[#1d2027] to-[#15171c] px-[5%] pb-2 pt-[5%] ${SIDE_SHADE[side]} ${
        side === "left" ? "pr-[7%]" : side === "right" ? "pl-[7%]" : "pl-[9%]"
      }`}
    >
      {exists ? (
        <>
          <ol className={`grid gap-[3%] ${pockets === 12 ? "grid-cols-4" : "grid-cols-3"}`}>
            {Array.from({ length: pockets }, (_, slot) => (
              <li key={slot}>
                <Pocket page={index} slot={slot} filled={slots.get(`${index}:${slot}`) ?? null} interactive={interactive} onOpen={onOpen} />
              </li>
            ))}
          </ol>
          <p className="mt-2 text-center text-[11px] text-muted/70">{index + 1}</p>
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
  onOpen: OpenPocket;
}

const SLEEVE =
  "relative block w-full rounded-[5%/3.6%] bg-white/[0.035] p-[4%] ring-1 ring-inset ring-white/10";
const SLEEVE_SHINE = (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(125deg,rgba(255,255,255,0.12)_0%,rgba(255,255,255,0)_32%,rgba(255,255,255,0)_72%,rgba(255,255,255,0.06)_100%)]"
  />
);

function Pocket({ page, slot, filled, interactive, onOpen }: PocketProps) {
  const where = `Page ${page + 1}, pocket ${slot + 1}`;
  const open = () => onOpen({ page, slot });

  if (!filled) {
    const body = (
      <>
        <span className="flex aspect-[63/88] w-full items-center justify-center rounded-[4.5%/3.2%] border border-dashed border-white/10 text-muted/60 transition-colors group-hover:border-accent/60 group-hover:text-accent">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-6 w-6">
            <path fill="currentColor" d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z" />
          </svg>
        </span>
        {SLEEVE_SHINE}
      </>
    );
    return interactive ? (
      <button type="button" onClick={open} aria-label={`${where}: empty. Add a card`} className={`group ${SLEEVE}`}>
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
      <span className="holo-card block" data-foil={foil} data-static="">
        <span className="holo-card__inner block">
          <CardImage imageUrl={filled.card.image_url} imageSource={filled.card.image_source} alt="" quality="low" sizes="(min-width: 1024px) 11vw, 30vw" />
          {foil !== "none" && <span aria-hidden="true" className="holo-card__foil" />}
        </span>
      </span>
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
      aria-label={`${where}: ${filled.card.display_name}, ${conditionLabel(filled.condition)}${variant ? `, ${variant}` : ""}. Inspect`}
      className={`${SLEEVE} transition-transform hover:-translate-y-0.5`}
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

/** Book width that keeps the pages within the viewport height on laptops. */
function bookMaxWidth(pockets: number, pagesAcross: 1 | 2): string {
  const cols = pockets === 12 ? 4 : 3;
  const pageHeightPerWidth = (3 / cols) * (88 / 63) * 1.12 + 0.1; // pockets + sleeves, gaps and margins
  const fromHeight = `calc((100dvh - 230px) / ${pageHeightPerWidth.toFixed(3)} * ${pagesAcross})`;
  return pagesAcross === 2 ? `max(760px, ${fromHeight})` : "560px";
}

function BookCover({ color, single = false, children }: { color: string; single?: boolean; children: ReactNode }) {
  const swatch = coverSwatch(color);
  const style: CSSProperties = {
    background: `linear-gradient(135deg, ${swatch} 0%, color-mix(in srgb, ${swatch} 62%, black) 100%)`,
  };
  return (
    <div style={style} className={`relative rounded-2xl p-2.5 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.85)] sm:p-3.5 ${single ? "pl-5 sm:pl-6" : ""}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(ellipse_at_25%_15%,rgba(255,255,255,0.14),transparent_55%)]" />
      {children}
    </div>
  );
}

/** Metal rings: across the spine of a spread, or along the left edge of a single page. */
function Rings({ layout }: { layout: "spine" | "edge" }) {
  const position = layout === "spine" ? "left-1/2 -translate-x-1/2 w-12" : "left-2.5 -translate-x-1/2 w-7 sm:left-3";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`absolute h-3.5 rounded-full bg-[linear-gradient(180deg,#f4f6fa_0%,#a9afba_35%,#5d6370_70%,#c9ced8_100%)] shadow-[0_3px_6px_rgba(0,0,0,0.6)] ${position}`}
          style={{ top: `${18 + i * 32}%` }}
        />
      ))}
    </div>
  );
}

/** The edges of the pages not shown, so the binder looks as thick as it is. */
function PageStack({ side, pagesHidden }: { side: "left" | "right"; pagesHidden: number }) {
  const px = Math.min(7, Math.ceil(Math.max(0, pagesHidden) / 4));
  if (px === 0) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-1 bg-[repeating-linear-gradient(90deg,#3a3f4a_0_1px,#16181d_1px_2px)]"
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
