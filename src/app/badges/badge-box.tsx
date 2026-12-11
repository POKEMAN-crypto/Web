"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from "react";
import { MetalBadge } from "@/components/badges/metal-badge";
import type { EarnedBadge } from "@/lib/badges/model";
import type { BadgeScene } from "./scene";

const PER_BOX = 12;

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The Badge Box: opens by itself; each badge can be picked up, turned around
 * and put back. Once a box is full, its owner gets a new empty one to swipe to. `owner` is whose it is, if not the viewer's; `start` a badge
 * to pick up at once.
 */
export function BadgeBox({ badges, owner, start }: { badges: EarnedBadge[]; owner?: string; start?: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<BadgeScene | null>(null);
  const putBack = useRef<HTMLButtonElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [chosen, setBox] = useState(0);
  const [held, setHeld] = useState<string | null>(null);

  const full = Math.floor(badges.length / PER_BOX);
  // Visitors don't see the empty one.
  const boxes = Math.max(1, owner ? Math.ceil(badges.length / PER_BOX) : full + 1);
  const box = Math.min(chosen, boxes - 1);
  const isEmpty = badges.length <= box * PER_BOX;
  const badge = badges.find((b) => b.id === held) ?? null;
  const index = badge ? badges.indexOf(badge) : -1;

  const fill = useEffectEvent(() =>
    scene.current?.show(
      badges.map((b) => ({ id: b.id, set: b.set, engraving: [b.name.toUpperCase(), ...(b.set ? [b.set.name] : []), when(b.earnedAt)] })),
      boxes,
    ),
  );

  const pickFirst = useEffectEvent(() => {
    if (start && !held && badges.some((b) => b.id === start)) pick(start);
  });

  useEffect(() => {
    const parent = stage.current;
    if (!parent) return;
    let gone = false;
    let opening: ReturnType<typeof setTimeout> | undefined;
    // A canvas of its own each time: one given back to the graphics card can't be used again.
    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full select-none";
    canvas.style.touchAction = "pan-y";
    canvas.setAttribute("aria-hidden", "true");
    parent.prepend(canvas);
    const fail = () => {
      if (gone) return;
      scene.current?.stop();
      scene.current = null;
      canvas.remove();
      setHeld(null);
      setState("failed");
    };
    // The device can take the graphics card back, e.g. when memory runs out.
    canvas.addEventListener("webglcontextlost", fail);
    import("./scene")
      .then(({ BadgeScene }) => {
        if (gone) return;
        scene.current = new BadgeScene(canvas, { onInspect: setHeld, onBox: setBox });
        fill();
        setState("ready");
        // Once the lid is up.
        opening = setTimeout(pickFirst, 1900);
      })
      .catch(fail);
    return () => {
      gone = true;
      clearTimeout(opening);
      scene.current?.stop();
      scene.current = null;
      canvas.remove();
    };
  }, []);

  useEffect(() => fill(), [badges, boxes]);

  useEffect(() => scene.current?.turnTo(box), [box, state]);

  useEffect(() => {
    scene.current?.inspect(held);
    if (held) {
      from.current ??= document.activeElement instanceof HTMLElement ? document.activeElement : null;
      putBack.current?.focus({ preventScroll: true });
    } else {
      from.current?.focus({ preventScroll: true });
      from.current = null;
    }
  }, [held]);

  function pick(id: string) {
    const at = badges.findIndex((b) => b.id === id);
    setBox(Math.floor(at / PER_BOX));
    setHeld(id);
    stage.current?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!held) {
      const to = box + (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0);
      if (to === box || to < 0 || to >= boxes) return;
      e.preventDefault();
      setBox(to);
      return;
    }
    if (e.key === "Escape") setHeld(null);
    else if (e.key === "ArrowLeft") scene.current?.nudge(-0.25, 0);
    else if (e.key === "ArrowRight") scene.current?.nudge(0.25, 0);
    else if (e.key === "ArrowUp") scene.current?.nudge(0, -0.2);
    else if (e.key === "ArrowDown") scene.current?.nudge(0, 0.2);
    else return;
    e.preventDefault();
  }

  const round = "flex h-11 w-11 items-center justify-center rounded-full border border-[#c9973c]/60 bg-black/50 text-xl text-[#f3d692] transition-colors hover:bg-black/80";

  return (
    <div className="space-y-4" onKeyDown={onKeyDown}>
      <div
        ref={stage}
        className="badge-stage relative h-[74dvh] max-h-[900px] min-h-[420px] scroll-mt-[4.5rem] overflow-hidden rounded-2xl border border-[#7a5a24]/50"
      >
        {state === "loading" && <p className="absolute inset-0 grid place-items-center text-sm text-muted">Bringing the box…</p>}
        {state === "failed" && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">Your browser can&apos;t show the box in 3D. Your badges are listed below.</p>
        )}

        {boxes > 1 && state === "ready" && !badge && (
          <div className="absolute right-3 top-3 flex items-center gap-2 sm:right-4 sm:top-4">
            <button type="button" aria-label="Previous box" disabled={box === 0} onClick={() => setBox(box - 1)} className={`${round} disabled:opacity-40`}>
              ‹
            </button>
            <span role="status" className="rounded-full bg-black/60 px-3 py-1.5 text-sm">
              Box {box + 1} of {boxes}
            </span>
            <button type="button" aria-label="Next box" disabled={box === boxes - 1} onClick={() => setBox(box + 1)} className={`${round} disabled:opacity-40`}>
              ›
            </button>
          </div>
        )}

        <div
          inert={!badge}
          className={`pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-linear-to-t from-black/80 to-transparent px-4 pb-5 pt-16 text-center transition-[opacity,translate] duration-300 ${
            badge ? "" : "translate-y-3 opacity-0"
          }`}
        >
          <div role="status">
            {badge && (
              <>
                <p className="font-serif text-xl font-semibold tracking-wide text-[#f3d692] sm:text-2xl">{badge.name}</p>
                <p className="text-sm">
                  {badge.set && <>{badge.set.name} · </>}
                  <span className="text-muted">earned {when(badge.earnedAt)}</span>
                </p>
              </>
            )}
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            {badges.length > 1 && (
              <button type="button" aria-label="Previous badge" onClick={() => pick(badges[(index + badges.length - 1) % badges.length].id)} className={round}>
                ‹
              </button>
            )}
            <button type="button" onClick={() => scene.current?.flip()} className="row-button">
              Turn it over
            </button>
            <button ref={putBack} type="button" onClick={() => setHeld(null)} className="row-button row-button--strong">
              Put it back
            </button>
            {badges.length > 1 && (
              <button type="button" aria-label="Next badge" onClick={() => pick(badges[(index + 1) % badges.length].id)} className={round}>
                ›
              </button>
            )}
          </div>
        </div>
      </div>

      {boxes > 1 && isEmpty && <p className="text-center text-sm text-[#f3d692]">A new box, ready for your next badge.</p>}

      {badges.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => pick(b.id)}
                disabled={state !== "ready"}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-left transition-colors enabled:hover:border-[#c9973c]/70 enabled:hover:bg-surface-2"
              >
                <MetalBadge set={b.set} className="h-12 w-12 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{b.set?.name ?? b.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {b.name} · {when(b.earnedAt)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : owner ? (
        <p className="text-sm text-muted">{owner} hasn&apos;t earned a badge yet.</p>
      ) : (
        <p className="text-sm text-muted">
          <span className="font-medium text-[#f3d692]">Your box is waiting for its first badge.</span>{" "}
          <Link href="/sets" className="text-accent underline-offset-2 hover:underline">
            Pick a set
          </Link>{" "}
          and complete its Master Set to earn a star.
        </p>
      )}
    </div>
  );
}
