import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { searchCollection, searchPublicBinders } from "@/lib/collection/queries";
import { getProfileByUsername } from "@/lib/profiles/queries";

/** Searches the signed-in user's own cards, or those in the public binders `of` someone. */
export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 120);
  const headers = { "Cache-Control": "private, no-store" };
  const of = request.nextUrl.searchParams.get("of");
  if (of) {
    const profile = await getProfileByUsername(of);
    return NextResponse.json({ hits: profile ? await searchPublicBinders(profile.id, query) : [] }, { headers });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Signed out." }, { status: 401 });
  return NextResponse.json({ hits: await searchCollection(user.id, query) }, { headers });
}
