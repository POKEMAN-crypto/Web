/** URL of the search page for a query and optional language filter. */
export function searchHref(query: string, lang?: string | null): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (lang) params.set("lang", lang);
  const qs = params.toString();
  return qs ? `/search?${qs}` : "/search";
}
