"use client";

import Link from "next/link";
import { useActionState } from "react";
import { register, type AuthState } from "@/app/login/actions";
import { EmailField, EmailSent, FormError, PasswordField, StaySignedIn, authButton } from "@/components/auth/fields";
import { PASSWORD_MIN } from "@/lib/auth-rules";

const INITIAL: AuthState = { error: null, email: "", stay: true, sent: null };

export function RegisterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(register, INITIAL);
  const login = `/login?next=${encodeURIComponent(next)}`;
  const link = "font-medium text-accent underline-offset-2 hover:underline";

  if (state.sent) {
    return (
      <EmailSent title="Confirm your email">
        <p>
          We sent a link to <span className="text-foreground">{state.email}</span>. Open it in this browser to finish creating your account.
        </p>
        <p>
          It may take a minute to arrive. If you don’t see it, check your spam folder. Already registered with this email?{" "}
          <Link href={login} className={link}>
            Sign in
          </Link>{" "}
          instead.
        </p>
      </EmailSent>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormError error={state.error} />
      <EmailField email={state.email} />
      <PasswordField isNew hint={`At least ${PASSWORD_MIN} characters.`} />
      <StaySignedIn stay={state.stay} />
      <button type="submit" disabled={pending} className={authButton}>
        {pending ? "Creating your account…" : "Create account"}
      </button>
      <p className="border-t border-border pt-5 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={login} className={link}>
          Sign in
        </Link>
      </p>
    </form>
  );
}
