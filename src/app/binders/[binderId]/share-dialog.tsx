"use client";

import Link from "next/link";
import { useCallback, useId, useState, useTransition } from "react";
import { Modal } from "@/components/ui/modal";
import { ShareButtons } from "@/components/ui/share-buttons";
import { profileHref, type ProfileSummary } from "@/lib/profiles/model";
import { removeShare, setBinderPublic, setShareLink, shareWithUser, type ActionResult } from "../actions";

interface ShareDialogProps {
  binderId: string;
  binderName: string;
  isPublic: boolean;
  /** The owner's username; null until they create a profile. */
  ownerUsername: string | null;
  people: ProfileSummary[];
  /** Full share-link URL, or null when the link is off. */
  linkUrl: string | null;
}

/** The owner's sharing controls: profile visibility, people, and the share link. */
export function ShareDialog(props: ShareDialogProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const shared = props.isPublic || props.people.length > 0 || props.linkUrl !== null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2"
      >
        Share
        {shared && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent">{props.isPublic ? "Public" : "Shared"}</span>}
      </button>
      {open && (
        <Modal title="Share binder" onClose={close}>
          <ShareControls {...props} />
        </Modal>
      )}
    </>
  );
}

function ShareControls({ binderId, binderName, isPublic, ownerUsername, people, linkUrl }: ShareDialogProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) after?.();
      else setError(result.error);
    });
  }

  return (
    <div className="space-y-6" aria-busy={pending}>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <section className="space-y-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="public-label" className="text-sm font-medium">
              Show on my profile
            </h3>
            <p id="public-help" className="text-sm text-muted">
              {isPublic ? "Public: anyone can find and view this binder on your profile." : "Private: only you, and anyone you share it with below."}
            </p>
          </div>
          <Switch
            checked={isPublic}
            disabled={pending || (!ownerUsername && !isPublic)}
            labelledBy="public-label"
            describedBy="public-help"
            onChange={(next) => run(() => setBinderPublic(binderId, next))}
          />
        </div>
        {ownerUsername ? (
          isPublic && (
            <Link href={profileHref(ownerUsername)} className="text-sm text-accent hover:underline">
              View your profile
            </Link>
          )
        ) : (
          <p className="text-sm">
            <Link href={`/profile?next=${encodeURIComponent(`/binders/${binderId}`)}`} className="text-accent hover:underline">
              Pick a username
            </Link>{" "}
            <span className="text-muted">first, so people can find you.</span>
          </p>
        )}
      </section>

      <section className="space-y-3 border-t border-border pt-5">
        <div>
          <h3 className="text-sm font-medium">Share with people</h3>
          <p className="text-sm text-muted">They’ll see it under “Shared with me”. They can look, not change anything.</p>
        </div>
        <SharePersonForm binderId={binderId} pending={pending} run={run} />
        {people.length > 0 && (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {people.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <Link href={profileHref(p.username)} className="min-w-0 truncate hover:underline">
                  {p.display_name ? `${p.display_name} (@${p.username})` : `@${p.username}`}
                </Link>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => removeShare(binderId, p.id))}
                  aria-label={`Stop sharing with @${p.username}`}
                  className="shrink-0 rounded-md px-2 py-1 text-muted hover:bg-surface-2 hover:text-foreground disabled:opacity-60"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 border-t border-border pt-5">
        <div>
          <h3 className="text-sm font-medium">Share link</h3>
          <p className="text-sm text-muted">
            Anyone with the link can view this binder, even without an account. It works while the binder is private too.
          </p>
        </div>
        {linkUrl ? (
          <div className="space-y-3">
            <label htmlFor="share-link" className="sr-only">
              Share link
            </label>
            <input
              id="share-link"
              readOnly
              value={linkUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs"
            />
            <ShareButtons url={linkUrl} title={binderName} />
            <div className="flex flex-wrap gap-2 text-sm">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => setShareLink(binderId, "reset"))}
                className="rounded-md px-2 py-1 text-muted hover:bg-surface-2 hover:text-foreground disabled:opacity-60"
              >
                Make a new link
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => setShareLink(binderId, "off"))}
                className="rounded-md px-2 py-1 text-danger hover:bg-danger/10 disabled:opacity-60"
              >
                Turn off link
              </button>
            </div>
            <p className="text-xs text-muted">A new link or turning it off stops the old link working straight away.</p>
          </div>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setShareLink(binderId, "create"))}
            className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Working…" : "Create link"}
          </button>
        )}
      </section>
    </div>
  );
}

function SharePersonForm({
  binderId,
  pending,
  run,
}: {
  binderId: string;
  pending: boolean;
  run: (action: () => Promise<ActionResult>, after?: () => void) => void;
}) {
  const [username, setUsername] = useState("");
  const inputId = useId();
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (username.trim()) run(() => shareWithUser(binderId, username), () => setUsername(""));
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Username
      </label>
      <input
        id={inputId}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="@username"
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none"
      />
      <button
        type="submit"
        disabled={pending || !username.trim()}
        className="h-10 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-2 disabled:opacity-60"
      >
        Share
      </button>
    </form>
  );
}

function Switch({
  checked,
  disabled,
  labelledBy,
  describedBy,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  labelledBy: string;
  describedBy: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? "bg-accent" : "bg-surface-2 ring-1 ring-inset ring-border"
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`}
      />
    </button>
  );
}
