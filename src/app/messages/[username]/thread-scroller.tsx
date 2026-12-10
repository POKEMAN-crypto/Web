"use client";

import { useEffect, useRef } from "react";

/**
 * The scrolling message list. Starts at the newest message and follows new
 * ones, unless the reader has scrolled up to read older messages.
 */
export function ThreadScroller({ lastId, children }: { lastId: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (first.current || nearBottom) el.scrollTop = el.scrollHeight;
    first.current = false;
  }, [lastId]);

  return (
    <div ref={ref} className="flex flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-4 sm:px-4" tabIndex={0} aria-label="Conversation">
      {children}
    </div>
  );
}
