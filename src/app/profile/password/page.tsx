import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = {
  title: "Your password",
  robots: { index: false },
};

export default function PasswordPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6 py-8 sm:py-16">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a password</h1>
        <p className="text-sm text-muted">You’ll sign in with your email and this password.</p>
      </div>
      <Suspense fallback={<div className="h-40" />}>
        <Password />
      </Suspense>
    </div>
  );
}

async function Password() {
  const user = await requireUser("/profile/password");
  return <PasswordForm email={user.email} />;
}
