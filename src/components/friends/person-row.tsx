import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/profiles/avatar";
import { Flag } from "@/components/profiles/flag";
import { profileHref, type PublicProfile } from "@/lib/profiles/model";

/** One person in a list: picture, name and flag linking to their profile, with actions (`children`) at the end. */
export function PersonRow({ profile, children }: { profile: PublicProfile; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <Link href={profileHref(profile.username)} className="group flex min-w-0 flex-1 basis-48 items-center gap-3 rounded-md">
        <Avatar profile={profile} className="h-10 w-10 text-base" />
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium group-hover:underline">{profile.display_name ?? `@${profile.username}`}</span>
            {profile.country && <Flag code={profile.country} />}
          </span>
          {profile.display_name && <span className="block truncate text-sm text-muted">@{profile.username}</span>}
        </span>
      </Link>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}

export function PersonList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">{children}</ul>;
}
