"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export interface SocialCounts {
  /** Friend requests waiting for an answer. */
  requests: number;
  /** Notifications not seen yet. */
  unread: number;
}

const POLL_SECONDS = 30;

/** The header's Social (friends) and Notifications icons. Their counts keep up while the page is on screen. */
export function SocialNav({ initial, linkClass }: { initial: SocialCounts; linkClass: string }) {
  const pathname = usePathname();
  // Counts fetched since the server last rendered the header; a new render replaces them.
  const [fetched, setFetched] = useState<{ since: SocialCounts; counts: SocialCounts } | null>(null);
  const counts = fetched?.since === initial ? fetched.counts : initial;
  const lastPath = useRef(pathname);

  useEffect(() => {
    const abort = new AbortController();
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/social-counts", { signal: abort.signal, cache: "no-store" });
        if (!res.ok) return;
        const data: unknown = await res.json();
        if (isCounts(data)) setFetched({ since: initial, counts: data });
      } catch {
        // Offline or navigating away: the next try will catch up.
      }
    };
    // The header outlives page changes, so it catches up on each one.
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      void load();
    }
    const timer = setInterval(() => void load(), POLL_SECONDS * 1000);
    const onVisible = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, initial]);

  return (
    <>
      <li>
        <Link href="/friends" title="Social" className={`${linkClass} relative inline-flex items-center gap-1.5`}>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="h-5 w-5 lg:hidden">
            <circle cx="7.5" cy="6.5" r="3" />
            <path d="M2 16.5c0-3.2 2.4-5 5.5-5s5.5 1.8 5.5 5M13 3.8a3 3 0 0 1 0 5.4M15 11.9c1.9.7 3 2.2 3 4.6" />
          </svg>
          <span className="max-lg:sr-only">Social</span>
          <CornerCount count={counts.requests} label={counts.requests === 1 ? "friend request" : "friend requests"} />
        </Link>
      </li>
      <li>
        <Link href="/notifications" title="Notifications" className={`${linkClass} relative inline-flex items-center`}>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="M5 8.5a5 5 0 0 1 10 0c0 4 1.5 5 1.5 5h-13s1.5-1 1.5-5ZM8.3 16.5a1.9 1.9 0 0 0 3.4 0" />
          </svg>
          <span className="sr-only">Notifications</span>
          <CornerCount count={counts.unread} label="new" />
        </Link>
      </li>
    </>
  );
}

function CornerCount({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null;
  return (
    <span className="absolute top-0.5 right-0 rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-accent-contrast">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

function isCounts(value: unknown): value is SocialCounts {
  return (
    typeof value === "object" &&
    value !== null &&
    "requests" in value &&
    "unread" in value &&
    typeof value.requests === "number" &&
    typeof value.unread === "number"
  );
}
