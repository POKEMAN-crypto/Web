import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeBox } from "@/app/badges/badge-box";
import { getCurrentUser } from "@/lib/auth";
import { listBadgesOf } from "@/lib/badges/queries";
import { profileHref, profileName } from "@/lib/profiles/model";
import { getProfileByUsername } from "@/lib/profiles/queries";

type Props = PageProps<"/u/[username]/badges">;

export const metadata: Metadata = {
  title: "Badge Box",
  robots: { index: false },
};

export default function ProfileBadgesPage({ params, searchParams }: Props) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<p className="text-muted">Bringing the box…</p>}>
        <Badges params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Badges({ params, searchParams }: Props) {
  const profile = await getProfileByUsername((await params).username);
  if (!profile) notFound();
  const [user, badges, { badge }] = await Promise.all([getCurrentUser(), listBadgesOf(profile.id), searchParams]);
  const name = profileName(profile);

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href={profileHref(profile.username)} className="hover:text-foreground">
          {name}
        </Link>
      </nav>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Badge Box</h1>
      <BadgeBox badges={badges} owner={user?.id === profile.id ? undefined : name} start={typeof badge === "string" ? badge : undefined} />
    </>
  );
}
