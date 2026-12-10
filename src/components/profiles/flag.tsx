import "server-only";
import * as flags from "country-flag-icons/string/3x2";
import { countryName } from "@/lib/profiles/countries";

const FLAGS: Record<string, string | undefined> = flags;

/**
 * A country's flag, drawn on the server from the bundled SVGs (emoji flags show
 * as plain letters on Windows). The SVG markup comes from the flag package, not
 * from users; the code is checked against the country list first.
 */
export function Flag({ code, className = "h-3.5 w-[21px]" }: { code: string; className?: string }) {
  const name = countryName(code);
  const svg = name ? FLAGS[code] : undefined;
  if (!name || !svg) return null;
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={`inline-block shrink-0 overflow-hidden rounded-[2px] shadow-[0_0_0_1px_rgb(255_255_255/0.12)] [&>svg]:h-full [&>svg]:w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
