"use client";

import { useState, useTransition } from "react";
import { addFriend, answerFriendRequest, removeFriend, type FriendResult } from "@/app/friends/actions";
import type { FriendState } from "@/lib/friends/model";

const base = "rounded-lg px-3 py-2 text-sm whitespace-nowrap disabled:opacity-60";
const plain = `${base} border border-border transition-colors hover:bg-surface-2`;
const strong = `${base} bg-accent font-semibold text-accent-contrast transition-opacity hover:opacity-90`;

/** Adds someone as a friend, answers their request, takes yours back, or ends the friendship. */
export function FriendButton({ userId, name, state }: { userId: string; name: string; state: FriendState }) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<FriendResult>) {
    setError(null);
    startTransition(async () => {
      let message: string | null = null;
      try {
        const result = await action();
        if (!result.ok) message = result.error;
      } catch {
        message = "That didn't work. Check your connection and try again.";
      }
      setConfirming(false);
      setError(message);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {state === "none" && (
          <button type="button" disabled={pending} onClick={() => run(() => addFriend(userId))} className={plain} aria-label={`Add friend: ${name}`}>
            {pending ? "Sending…" : "Add friend"}
          </button>
        )}
        {state === "outgoing" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => removeFriend(userId))}
            className={`${plain} text-muted`}
            aria-label={`Cancel request to ${name}`}
          >
            {pending ? "Cancelling…" : "Cancel request"}
          </button>
        )}
        {state === "incoming" && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => answerFriendRequest(userId, true))}
              className={strong}
              aria-label={`Accept friend request from ${name}`}
            >
              Accept
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => answerFriendRequest(userId, false))}
              className={plain}
              aria-label={`Decline friend request from ${name}`}
            >
              Decline
            </button>
          </>
        )}
        {state === "friends" &&
          (confirming ? (
            <>
              <button
                type="button"
                autoFocus
                disabled={pending}
                onClick={() => run(() => removeFriend(userId))}
                className={`${plain} text-danger`}
                aria-label={`Remove friend ${name}`}
              >
                {pending ? "Removing…" : "Remove friend"}
              </button>
              <button type="button" disabled={pending} onClick={() => setConfirming(false)} className={plain}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={plain} aria-label={`Friends with ${name}; remove`}>
              <span aria-hidden="true" className="text-accent">
                ✓
              </span>{" "}
              Friends
            </button>
          ))}
      </div>
      {error && (
        <p role="alert" className="max-w-60 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
