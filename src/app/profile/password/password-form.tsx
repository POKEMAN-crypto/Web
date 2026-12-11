"use client";

import Link from "next/link";
import { useActionState } from "react";
import { EmailSent, FormError, PasswordField, authButton } from "@/components/auth/fields";
import { PASSWORD_MIN } from "@/lib/auth-rules";
import { setPassword, type PasswordState } from "./actions";

export function PasswordForm({ email }: { email: string | null }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(setPassword, { error: null, done: false });

  if (state.done) {
    return (
      <EmailSent title="Your password is saved">
        <p>From now on, sign in with your email and this password. Any other devices were signed out.</p>
        <p>
          <Link href="/collection" className="font-medium text-accent underline-offset-2 hover:underline">
            Go to your collection
          </Link>
        </p>
      </EmailSent>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      {/* For password managers: which account it's for. */}
      <input type="hidden" name="email" autoComplete="username" defaultValue={email ?? ""} />
      <FormError error={state.error} />
      <PasswordField isNew label="New password" hint={`At least ${PASSWORD_MIN} characters.`} />
      <button type="submit" disabled={pending} className={authButton}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
