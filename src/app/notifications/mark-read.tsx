"use client";

import { useEffect, useState } from "react";
import { markNotificationsRead } from "./actions";

/** Once the list is on screen, marks everything up to `until` as seen. */
export function MarkRead({ until }: { until: string }) {
  useEffect(() => {
    void markNotificationsRead(until).catch(() => {
      // Stays new until the next visit.
    });
  }, [until]);
  return null;
}

/** The "new" dot. Stays while the page is open, though seeing the list marks it read. */
export function NewDot({ unread }: { unread: boolean }) {
  const [isNew] = useState(unread);
  if (!isNew) return null;
  return (
    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent">
      <span className="sr-only">New</span>
    </span>
  );
}
