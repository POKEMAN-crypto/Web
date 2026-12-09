import { NextResponse, type NextRequest } from "next/server";
import { ENABLED_LANGS, parsePage } from "@/lib/catalogue/constants";
import { searchCards } from "@/lib/catalogue/queries";

/** Card search for the binder card picker. Public catalogue data only. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = (params.get("q") ?? "").slice(0, 120);
  if (!query.trim()) return NextResponse.json({ results: [], hasMore: false });

  const page = parsePage(params.get("page") ?? undefined);
  const { results, hasMore } = await searchCards(query, ENABLED_LANGS.length === 1 ? ENABLED_LANGS[0] : null, page);
  return NextResponse.json({
    hasMore,
    results: results.map((r) => ({
      id: r.id,
      display_name: r.display_name,
      name: r.name,
      set_name: r.set_name,
      rarity: r.rarity,
      image_url: r.image_url,
      image_source: r.image_source,
      has_normal: r.has_normal,
      has_holo: r.has_holo,
      has_reverse: r.has_reverse,
      has_first_edition: r.has_first_edition,
    })),
  });
}
