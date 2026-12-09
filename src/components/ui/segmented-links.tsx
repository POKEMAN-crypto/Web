import Link from "next/link";

export interface SegmentOption {
  label: string;
  href: string;
  active: boolean;
}

/** A row of mutually exclusive filter links (e.g. language), keyboard and screen-reader friendly. */
export function SegmentedLinks({ label, options }: { label: string; options: SegmentOption[] }) {
  return (
    <nav aria-label={label}>
      <ul className="inline-flex rounded-lg border border-border bg-surface p-1">
        {options.map((o) => (
          <li key={o.href}>
            <Link
              href={o.href}
              aria-current={o.active ? "page" : undefined}
              scroll={false}
              className={`block rounded-md px-3 py-1.5 text-sm transition-colors ${
                o.active ? "bg-surface-2 font-medium text-foreground" : "text-muted hover:text-foreground"
              }`}
            >
              {o.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
