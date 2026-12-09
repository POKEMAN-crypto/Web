import { NextResponse, type NextRequest } from "next/server";
import { ENABLED_LANGS } from "@/lib/catalogue/constants";
import { searchCards } from "@/lib/catalogue/queries";

/** Card search for the binder card picker. Public catalogue data only. */
export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 120);
  if (!query.trim()) return NextResponse.json({ results: [] });

  const { results } = await searchCards(query, ENABLED_LANGS.length === 1 ? ENABLED_LANGS[0] : null, 1);
  return NextResponse.json({
    results: results.slice(0, 24).map((r) => ({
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
