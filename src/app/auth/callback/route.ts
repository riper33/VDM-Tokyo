import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getPublicSupabaseEnv } from "@/lib/env";

/**
 * Handles Supabase Auth email callbacks (invite, password recovery, magic link)
 * supporting both PKCE (?code=...) and OTP (?token_hash=...&type=...).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as
    | "invite"
    | "recovery"
    | "signup"
    | "magiclink"
    | "email"
    | null;
  const next = searchParams.get("next") ?? "/set-password";
  const safeNext = next.startsWith("/") ? next : "/set-password";

  let response = NextResponse.redirect(`${origin}${safeNext}`);
  const { url, publishableKey } = getPublicSupabaseEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return response;
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) return response;
  }

  return NextResponse.redirect(
    `${origin}/set-password?error=invalid_or_expired_link`
  );
}
