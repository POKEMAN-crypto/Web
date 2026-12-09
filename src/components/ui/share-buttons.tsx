"use client";

import { useState, useSyncExternalStore } from "react";

const noop = () => () => {};
/** Whether the device has a native share sheet (phones, some desktops). False while server rendering. */
function useCanShare(): boolean {
  return useSyncExternalStore(
    noop,
    () => typeof navigator.share === "function",
    () => false,
  );
}

const button = "rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-60";

/** "Copy link", plus "Share…" where the device has a share sheet. */
export function ShareButtons({ url, title, copyLabel = "Copy link" }: { url: string; title: string; copyLabel?: string }) {
  const canShare = useCanShare();
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    setTimeout(() => setStatus("idle"), 2500);
  }

  async function share() {
    try {
      await navigator.share({ title, url });
    } catch {
      // Closing the share sheet rejects too; nothing to do.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className={button}>
        {status === "copied" ? "Copied!" : copyLabel}
      </button>
      {canShare && (
        <button type="button" onClick={share} className={button}>
          Share…
        </button>
      )}
      <span role="status" className="sr-only">
        {status === "copied" ? "Link copied" : status === "failed" ? "Couldn't copy. Select the link and copy it." : ""}
      </span>
      {status === "failed" && <span className="text-xs text-danger">Couldn’t copy. Select the link and copy it.</span>}
    </div>
  );
}
