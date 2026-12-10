import { countries } from "country-flag-icons";

// Countries a collector can show on their profile: the ISO 3166-1 alpha-2
// codes the flag set has, named in English, sorted by name.

const names = new Intl.DisplayNames(["en"], { type: "region" });
const NOT_COUNTRIES = new Set(["EU", "UN", "XC", "XO"]);

export interface Country {
  code: string;
  name: string;
}

export const COUNTRIES: readonly Country[] = countries
  .filter((code) => /^[A-Z]{2}$/.test(code) && !NOT_COUNTRIES.has(code))
  .map((code) => ({ code, name: names.of(code) ?? code }))
  .filter((c) => c.name !== c.code)
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

/** A valid country code from untrusted input; null for "none", undefined if unknown. */
export function parseCountry(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const code = value.trim().toUpperCase();
  return BY_CODE.has(code) ? code : undefined;
}

export function countryName(code: string | null | undefined): string | null {
  return code ? (BY_CODE.get(code)?.name ?? null) : null;
}
