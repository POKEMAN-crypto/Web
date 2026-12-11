"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CardImage } from "@/components/cards/card-image";

/** A search box whose results drop down over what's below it. */
export function Finder({
  label,
  placeholder,
  query,
  onQuery,
  onEnter,
  status,
  children,
}: {
  label: string;
  placeholder: string;
  query: string;
  onQuery: (query: string) => void;
  /** Enter picks the first result. */
  onEnter?: () => void;
  /** What's shown instead of results, e.g. that there are none. */
  status: string | null;
  /** The results, as list items. */
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const open = query.trim() !== "";

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      onQuery("");
      box.current?.querySelector("input")?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const items = [...(box.current?.querySelectorAll<HTMLElement>("[data-hit]") ?? [])];
      if (items.length === 0) return;
      e.preventDefault();
      const at = items.findIndex((i) => i === document.activeElement);
      const to = at + (e.key === "ArrowDown" ? 1 : -1);
      if (to < 0) box.current?.querySelector("input")?.focus();
      else items[Math.min(to, items.length - 1)].focus();
    }
  }

  return (
    <div ref={box} className="relative" onKeyDown={onKeyDown}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute left-3.5 top-3 h-5 w-5 text-muted">
        <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" d="m17 17-3.8-3.8M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12Z" />
      </svg>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className="h-11 w-full rounded-xl border border-border bg-surface pl-11 pr-4 text-base focus:border-focus focus:outline-none"
      />
      {open && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 max-h-[min(26rem,60dvh)] overflow-y-auto rounded-xl border border-border bg-surface shadow-2xl">
          <p role="status" className={status ? "px-4 py-3 text-sm text-muted" : "sr-only"}>
            {status}
          </p>
          <ul className="divide-y divide-border">{children}</ul>
        </div>
      )}
    </div>
  );
}

/** What a result shows; goes inside a link or button with `hitClass` and data-hit. */
export function FinderHit({ imageUrl, imageSource, name, detail, where }: { imageUrl: string | null; imageSource: string; name: string; detail?: string; where: string }) {
  return (
    <>
      <span className="w-10 shrink-0">
        <CardImage imageUrl={imageUrl} imageSource={imageSource} alt="" quality="low" sizes="40px" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
      </span>
      <span className="max-w-[45%] shrink-0 truncate text-right text-xs text-accent">{where}</span>
    </>
  );
}

export const hitClass = "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2";
