import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted">That card or set doesn’t exist, or the link is wrong.</p>
      <div className="flex justify-center gap-3">
        <Link href="/search" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast">
          Search cards
        </Link>
        <Link href="/sets" className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-2">
          Browse sets
        </Link>
      </div>
    </div>
  );
}
