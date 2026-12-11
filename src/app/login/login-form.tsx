"use client";

import Link from "next/link";
import { useActionState } from "react";
import { EmailField, EmailSent, FormError, PasswordField, StaySignedIn, authButton } from "@/components/auth/fields";
import { signIn, type AuthState } from "./actions";

const INITIAL: AuthState = { error: null, email: "", stay: true, sent: null };
const quiet = "py-2 text-accent underline-offset-2 hover:underline disabled:opacity-60";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, INITIAL);

  if (state.sent) {
    return (
      <EmailSent title="Check your email">
        <p>
          If <span className="text-foreground">{state.email}</span> has an account, we sent it a link{" "}
          {state.sent === "reset" ? "to choose a new password" : "to sign in"}. Open it in this browser.
        </p>
        <p>It may take a minute to arrive. If you don’t see it, check your spam folder.</p>
      </EmailSent>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormError error={state.error} />
      <EmailField email={state.email} />
      <PasswordField />
      <StaySignedIn stay={state.stay} />
      <button type="submit" name="intent" value="password" disabled={pending} className={authButton}>
        {pending ? "One moment…" : "Sign in"}
      </button>
      <div className="flex flex-wrap justify-between gap-x-4 text-sm">
        <button type="submit" name="intent" value="reset" disabled={pending} className={quiet}>
          Forgot your password?
        </button>
        <button type="submit" name="intent" value="link" disabled={pending} className={quiet}>
          Email me a sign-in link
        </button>
      </div>
      <p className="border-t border-border pt-5 text-center text-sm text-muted">
        New here?{" "}
        <Link href={`/register?next=${encodeURIComponent(next)}`} className="font-medium text-accent underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
