"use client";

import { useActionState } from "react";
import { sendSignInLink, type SignInState } from "./actions";

const INITIAL: SignInState = { status: "idle" };

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(sendSignInLink, INITIAL);

  if (state.status === "sent") {
    return (
      <div role="status" className="space-y-3 rounded-xl border border-border bg-surface p-5">
        <p className="font-medium">Check your email</p>
        <p className="text-sm text-muted">
          We sent a sign-in link to <span className="text-foreground">{state.email}</span>. Open it on this device to
          sign in. It may take a minute to arrive; check your spam folder if you don’t see it.
        </p>
      </div>
    );
  }

  const error = state.status === "error" ? state.message : null;
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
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
          defaultValue={state.status === "error" ? state.email : ""}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "email-error" : undefined}
          className="h-12 w-full rounded-lg border border-border bg-surface px-4 text-base placeholder:text-muted focus:border-focus focus:outline-none"
          placeholder="you@example.com"
        />
        {error && (
          <p id="email-error" role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-lg bg-accent font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      <p className="text-xs text-muted">No password needed. New here? The same link creates your account.</p>
    </form>
  );
}
