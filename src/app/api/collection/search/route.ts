import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { searchCollection } from "@/lib/collection/queries";

/** Searches the signed-in user's own cards. */
export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 120);
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Signed out." }, { status: 401 });
  return NextResponse.json({ hits: await searchCollection(user.id, query) }, { headers: { "Cache-Control": "private, no-store" } });
}
