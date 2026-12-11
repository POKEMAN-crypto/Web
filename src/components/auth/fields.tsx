"use client";

import { useState } from "react";

export const authInput =
  "h-12 w-full rounded-lg border border-border bg-surface px-4 text-base placeholder:text-muted focus:border-focus focus:outline-none";
export const authButton =
  "h-12 w-full rounded-lg bg-accent font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60";

export function EmailField({ email }: { email: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="email" className="block text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        defaultValue={email}
        key={email}
        className={authInput}
        placeholder="you@example.com"
      />
    </div>
  );
}

/** A password, which can be shown while typing it. */
export function PasswordField({ isNew = false, label = "Password", hint }: { isNew?: boolean; label?: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <label htmlFor="password" className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id="password"
          name="password"
          type={shown ? "text" : "password"}
          required
          autoComplete={isNew ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={hint ? "password-hint" : undefined}
          className={`${authInput} pr-18`}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-pressed={shown}
          aria-label="Show password"
          className="absolute inset-y-1 right-1 rounded-md px-3 text-sm text-muted hover:text-foreground"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {hint && (
        <p id="password-hint" className="text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function StaySignedIn({ stay }: { stay: boolean }) {
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2.5 py-1 text-sm">
      <input type="checkbox" name="stay" defaultChecked={stay} key={String(stay)} className="h-4.5 w-4.5 accent-accent" />
      Stay signed in
    </label>
  );
}

export function FormError({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
      {error}
    </p>
  ) : null;
}

/** Takes the form's place once an email is on its way. */
export function EmailSent({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status" className="space-y-3 rounded-xl border border-border bg-surface p-5">
      <p className="font-medium">{title}</p>
      <div className="space-y-2 text-sm text-muted">{children}</div>
    </div>
  );
}
