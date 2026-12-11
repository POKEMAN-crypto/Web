import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/auth";
import { userDb } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"];

function isOtpType(value: string | null): value is EmailOtpType {
  return OTP_TYPES.some((t) => t === value);
}

/**
 * Where links in emails land (sign-in, confirming an account, a new password). Supports both link styles Supabase can
 * send: a PKCE `code` (default template) and a `token_hash` (custom template).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeReturnPath(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  const db = await userDb();
  let userId: string | undefined;
  if (code) {
    userId = (await db.auth.exchangeCodeForSession(code)).data.user?.id;
  } else if (tokenHash && isOtpType(type)) {
    userId = (await db.auth.verifyOtp({ token_hash: tokenHash, type })).data.user?.id;
  }

  let destination = `/login?error=link&next=${encodeURIComponent(next)}`;
  if (userId) {
    destination = next;
    // New here: pick a username first.
    if (!next.startsWith("/welcome") && !next.startsWith("/profile/password")) {
      const { data: profile } = await db.from("profiles").select("id").eq("id", userId).maybeSingle();
      if (!profile) destination = `/welcome?next=${encodeURIComponent(next)}`;
    }
  }
  return NextResponse.redirect(new URL(destination, url.origin));
}
