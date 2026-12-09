import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"];

function isOtpType(value: string | null): value is EmailOtpType {
  return OTP_TYPES.some((t) => t === value);
}

/**
 * Where the emailed sign-in link lands. Supports both link styles Supabase can
 * send: a PKCE `code` (default template) and a `token_hash` (custom template).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeReturnPath(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  const db = await userDb();
  let ok = false;
  if (code) {
    ok = !(await db.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && isOtpType(type)) {
    ok = !(await db.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  const destination = ok ? next : `/login?error=link&next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(new URL(destination, url.origin));
}
