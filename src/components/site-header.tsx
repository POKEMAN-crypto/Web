import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/auth/actions";
import { Avatar } from "@/components/profiles/avatar";
import { SocialNav } from "@/components/social-nav";
import { getCurrentUser } from "@/lib/auth";
import { countFriendRequests } from "@/lib/friends/queries";
import { countUnreadNotifications } from "@/lib/notifications/queries";
import { profileHref } from "@/lib/profiles/model";
import { getMyProfile } from "@/lib/profiles/queries";
import { countUnreadConversations } from "@/lib/messages/queries";
import { countIncomingOffers } from "@/lib/trades/queries";
import { SITE_NAME } from "@/lib/site";

const NAV = [
  { href: "/search", label: "Search" },
  { href: "/sets", label: "Sets" },
] as const;

const navLink = "rounded-md px-2 py-2 text-sm min-[400px]:px-2.5 text-muted transition-colors hover:bg-surface-2 hover:text-foreground sm:px-3";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-6 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden="true" className="inline-block h-6 w-[18px] rounded-[3px] bg-gradient-to-br from-accent to-amber-600 shadow" />
          <span className="hidden min-[400px]:inline">{SITE_NAME}</span>
        </Link>
        <nav aria-label="Main" className="ml-auto min-w-0 overflow-x-auto [scrollbar-width:none]">
          <ul className="flex items-center min-[400px]:gap-0.5 sm:gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={`${navLink} inline-flex items-center`}>
                  {item.href === "/search" && (
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5 lg:hidden">
                      <circle cx="8.5" cy="8.5" r="5.5" />
                      <path strokeLinecap="round" d="m12.5 12.5 4.5 4.5" />
                    </svg>
                  )}
                  <span className={item.href === "/search" ? "max-lg:sr-only" : undefined}>{item.label}</span>
                </Link>
              </li>
            ))}
            <Suspense fallback={<li aria-hidden="true" className="h-9 w-[72px]" />}>
              <AccountNav />
            </Suspense>
          </ul>
        </nav>
      </div>
    </header>
  );
}

async function AccountNav() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <li>
        <Link
          href="/login"
          className="ml-1 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
        >
          Sign in
        </Link>
      </li>
    );
  }
  const [profile, offers, unread, requests, notifications] = await Promise.all([
    getMyProfile(),
    countIncomingOffers(user.id),
    countUnreadConversations(),
    countFriendRequests(user.id),
    countUnreadNotifications(user.id),
  ]);
  return (
    <>
      <li>
        <Link href="/collection" className={`${navLink} inline-flex items-center font-medium text-foreground`}>
          {/* On phones and tablets icons stand in for the words, so the header fits. */}
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="h-5 w-5 lg:hidden">
            <rect x="3" y="2.5" width="14" height="15" rx="2" />
            <path d="M6.5 2.5v15M9.5 6.5H14M9.5 9.5H14" />
          </svg>
          <span className="max-lg:sr-only">Collection</span>
        </Link>
      </li>
      <li>
        <Link href="/trades" className={`${navLink} relative inline-flex items-center gap-1.5`}>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5 lg:hidden"
          >
            <path d="M3 7h13m-3.5-3.5L16 7l-3.5 3.5M17 13H4m3.5-3.5L4 13l3.5 3.5" />
          </svg>
          <span className="max-lg:sr-only">Trades</span>
          {offers > 0 && (
            <span className="rounded-full bg-accent px-1.5 text-xs font-semibold leading-5 text-accent-contrast max-lg:absolute max-lg:top-0.5 max-lg:right-0 max-lg:px-1 max-lg:text-[10px] max-lg:leading-4">
              {offers}
              <span className="sr-only"> {offers === 1 ? "offer" : "offers"} waiting</span>
            </span>
          )}
        </Link>
      </li>
      <li>
        <Link href="/messages" className={`${navLink} relative inline-flex items-center gap-1.5`}>
          {/* On phones and tablets a chat icon stands in for the word, so the header fits. */}
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5 lg:hidden">
            <path strokeLinejoin="round" d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5Z" />
          </svg>
          <span className="max-lg:sr-only">Messages</span>
          {unread > 0 && (
            <span className="rounded-full bg-accent px-1.5 text-xs font-semibold leading-5 text-accent-contrast max-lg:absolute max-lg:top-0.5 max-lg:right-0 max-lg:px-1 max-lg:text-[10px] max-lg:leading-4">
              {unread}
              <span className="sr-only"> unread</span>
            </span>
          )}
        </Link>
      </li>
      <SocialNav initial={{ requests, unread: notifications }} linkClass={navLink} />
      <li>
        <Link href={profile ? profileHref(profile.username) : "/profile"} className={`${navLink} inline-flex items-center`}>
          {/* On phones and tablets the profile picture (or initial) stands in for the word. */}
          <Avatar profile={profile} className="h-6 w-6 text-xs lg:hidden" />
          <span className="max-lg:sr-only">Profile</span>
        </Link>
      </li>
      <li className="hidden sm:block">
        <form action={signOut}>
          <button type="submit" className={navLink} title={user.email ?? undefined}>
            Sign out
          </button>
        </form>
      </li>
    </>
  );
}
