"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { searchHref } from "@/lib/catalogue/search-href";

interface SearchBoxProps {
  defaultQuery?: string;
  lang?: string | null;
  /** Update results while typing (on the search page). Otherwise submit navigates to /search. */
  live?: boolean;
  autoFocus?: boolean;
}

const DEBOUNCE_MS = 250;

export function SearchBox({ defaultQuery = "", lang = null, live = false, autoFocus = false }: SearchBoxProps) {
  const router = useRouter();
  const [value, setValue] = useState(defaultQuery);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function onChange(next: string) {
    setValue(next);
    if (!live) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // replace (not push) so typing doesn't flood the back button history;
      // transitions let React drop results for queries the user typed past.
      startTransition(() => router.replace(searchHref(next, lang), { scroll: false }));
    }, DEBOUNCE_MS);
  }

  return (
    <Form action="/search" role="search" className="relative w-full" aria-busy={isPending}>
      <label htmlFor="card-search" className="sr-only">
        Search cards
      </label>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
      >
        <path
          fill="currentColor"
          d="M8.5 3a5.5 5.5 0 1 0 3.36 9.86l3.64 3.64a.75.75 0 1 0 1.06-1.06l-3.64-3.64A5.5 5.5 0 0 0 8.5 3Zm-4 5.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
        />
      </svg>
      <input
        id="card-search"
        name="q"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder='Try "Slaking RS 12" or "charizard ex"'
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        autoFocus={autoFocus}
        className="h-14 w-full rounded-xl border border-border bg-surface pl-12 pr-28 text-base text-foreground shadow-inner placeholder:text-muted focus:border-focus focus:outline-none"
      />
      {lang && <input type="hidden" name="lang" value={lang} />}
      <button
        type="submit"
        className="absolute right-2 top-1/2 h-10 -translate-y-1/2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
      >
        Search
      </button>
      {live && (
        <p role="status" className="absolute -bottom-5 left-1 text-xs text-muted">
          {isPending ? "Searching…" : ""}
        </p>
      )}
    </Form>
  );
}
