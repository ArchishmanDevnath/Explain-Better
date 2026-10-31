import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Landing point for magic links and email-confirmation links. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = url.searchParams.get("next") ?? "/progress";
  // Only allow redirects inside this site ("/\evil.com" resolves off-site, so compare origins).
  const resolved = next.startsWith("/") ? new URL(next, url.origin) : null;
  const safeNext = resolved && resolved.origin === url.origin ? resolved.pathname + resolved.search : "/progress";
  const supabase = await createClient();

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  // On failure, send people to the account page, which explains and offers to log in.
  const target = new URL(ok ? safeNext : "/account", url.origin);
  target.searchParams.set(ok ? "welcome" : "link_error", "1");
  return NextResponse.redirect(target);
}
