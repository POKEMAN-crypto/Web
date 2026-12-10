"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * A time in the reader's own time zone. The server doesn't know that zone, so
 * the text appears once the page is running in the browser.
 */
export function LocalTime({ iso, format, className }: { iso: string; format: "time" | "day" | "dayTime"; className?: string }) {
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const date = new Date(iso);
  let text = "";
  if (inBrowser) {
    if (format === "time") text = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    else if (format === "day") text = dayLabel(date);
    else text = isToday(date) ? date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : shortDay(date);
  }
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}

function isToday(d: Date): boolean {
  return d.toDateString() === new Date().toDateString();
}

function shortDay(d: Date): string {
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

function dayLabel(d: Date): string {
  if (isToday(d)) return "Today";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
