import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { requireUser, safeReturnPath } from "@/lib/auth";
import { getMyProfile } from "@/lib/profiles/queries";
import { ProfileForm } from "./profile-form";
import { ProfileImages } from "./profile-images";

export const metadata: Metadata = {
  title: "Your profile",
  robots: { index: false },
};

export default function ProfileSettingsPage({ searchParams }: PageProps<"/profile">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<p className="text-muted">Loading your profile…</p>}>
        <ProfileSettings searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProfileSettings({ searchParams }: Pick<PageProps<"/profile">, "searchParams">) {
  const user = await requireUser("/profile");
  const profile = await getMyProfile();
  const nextParam = (await searchParams).next;
  const next = typeof nextParam === "string" ? safeReturnPath(nextParam, "") : "";
  if (!profile) redirect(`/welcome${next ? `?next=${encodeURIComponent(next)}` : ""}`);

  return (
    <>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Edit profile</h1>
        <p className="text-sm text-muted">
          Change how other collectors see you.
        </p>
      </div>
      <ProfileImages username={profile.username} avatarPath={profile.avatar_path} bannerPath={profile.banner_path} />
      <section aria-labelledby="details-heading" className="space-y-4">
        <h2 id="details-heading" className="text-lg font-semibold">
          Details
        </h2>
        <ProfileForm
          username={profile.username}
          displayName={profile.display_name ?? ""}
          bio={profile.bio ?? ""}
          country={profile.country ?? ""}
          next={next}
        />
      </section>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
        <Link href="/profile/password" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2">
          Set or change password
        </Link>
        <form action={signOut}>
          <button type="submit" className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-foreground">
            Sign out{user.email ? ` (${user.email})` : ""}
          </button>
        </form>
      </div>
    </>
  );
}
