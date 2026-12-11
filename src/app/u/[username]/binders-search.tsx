"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CardFinder } from "@/components/search/card-finder";

interface BindersSearchProps {
  username: string;
  /** Whose binders they are, if not one's own. */
  name: string | null;
  count: number;
}

/** The "Public binders" heading, with a magnifier that opens a search for a card in them. */
export function BindersSearch({ username, name, count }: BindersSearchProps) {
  const [open, setOpen] = useState(false);
  const barId = useId();
  const bar = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  function toggle() {
    // At once, so that phones bring up the keyboard.
    flushSync(() => setOpen(!open));
    bar.current?.querySelector("input")?.focus();
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <h2 id="binders-heading" className="text-lg font-semibold">
          Public binders <span className="font-normal text-muted">({count})</span>
        </h2>
        {count > 0 && (
          <button
            ref={button}
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls={open ? barId : undefined}
            aria-label="Find a card in these binders"
            title="Find a card"
            className={`-my-2 flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-surface-2 hover:text-foreground ${open ? "text-accent" : "text-muted"}`}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5">
              <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" d="m17 17-3.8-3.8M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12Z" />
            </svg>
          </button>
        )}
      </div>
      {open && (
        <div
          ref={bar}
          id={barId}
          onKeyDown={(e) => {
            // Escape empties the box first, then closes it.
            if (e.key !== "Escape" || bar.current?.querySelector("input")?.value) return;
            setOpen(false);
            button.current?.focus();
          }}
          className="transition duration-200 motion-reduce:transition-none starting:-translate-y-2 starting:opacity-0"
        >
          <CardFinder
            of={username}
            label={name ? `Search ${name}’s binders` : "Search your public binders"}
            placeholder={name ? `Find a card in ${name}’s binders` : "Find a card in your public binders"}
            none={(q) => `No card called “${q}” in these binders.`}
          />
        </div>
      )}
    </>
  );
}
