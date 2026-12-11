import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser, safeReturnPath } from "@/lib/auth";
import { getMyProfile } from "@/lib/profiles/queries";
import { SITE_NAME } from "@/lib/site";
import { WelcomeForm } from "./welcome-form";

export const metadata: Metadata = {
  title: "Welcome",
  robots: { index: false },
};

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <div className="mx-auto max-w-sm space-y-6 py-6 sm:py-12">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Welcome to {SITE_NAME}</h1>
        <p className="text-sm text-muted">One last step: how should other collectors know you?</p>
      </div>
      <Suspense fallback={<div className="h-96" />}>
        <Welcome searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Welcome({ searchParams }: Pick<PageProps<"/welcome">, "searchParams">) {
  const next = safeReturnPath((await searchParams).next);
  await requireUser(`/welcome?next=${encodeURIComponent(next)}`);
  if (await getMyProfile()) redirect(next);
  return <WelcomeForm next={next} />;
}
