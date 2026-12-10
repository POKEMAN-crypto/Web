"use client";

import { useRef, useState, useTransition } from "react";
import { MESSAGE_MAX } from "@/lib/messages/model";
import { sendMessage } from "../actions";

/** Writes and sends a message. Enter sends; Shift+Enter starts a new line. */
export function Composer({ username, name }: { username: string; name: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const length = [...text].length;
  const empty = text.trim() === "";

  function send() {
    if (empty || pending || length > MESSAGE_MAX) return;
    const body = text;
    setError(null);
    startTransition(async () => {
      const result = await sendMessage(username, body);
      if (result.ok) {
        setText("");
        inputRef.current?.focus();
      } else setError(result.error);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="border-t border-border p-3"
    >
      {error && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <label htmlFor="message" className="sr-only">
          Message to {name}
        </label>
        <textarea
          id="message"
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder={`Message ${name}`}
          aria-describedby={length > MESSAGE_MAX - 200 ? "message-count" : undefined}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-base [field-sizing:content] focus:border-focus focus:outline-none"
        />
        <button
          type="submit"
          disabled={empty || pending || length > MESSAGE_MAX}
          className="h-11 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
      {length > MESSAGE_MAX - 200 && (
        <p id="message-count" aria-live="polite" className={`mt-1 text-right text-xs tabular-nums ${length > MESSAGE_MAX ? "text-danger" : "text-muted"}`}>
          {length}/{MESSAGE_MAX}
        </p>
      )}
    </form>
  );
}
