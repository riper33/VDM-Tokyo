import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv } from "@/lib/env";

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const searchParams = request.nextUrl.searchParams;
  const hasAuthCallbackParam =
    searchParams.has("code") ||
    (searchParams.has("token_hash") && searchParams.has("type"));

  // If Supabase redirects an invite/reset link to "/" (Site URL fallback),
  // forward directly to /set-password preserving the code/token params!
  if (hasAuthCallbackParam && pathname !== "/auth/callback" && pathname !== "/set-password") {
    const setupUrl = request.nextUrl.clone();
    setupUrl.pathname = "/set-password";
    return NextResponse.redirect(setupUrl);
  }

  const isAuthPage =
    pathname.startsWith("/login") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/set-password") ||
    pathname.startsWith("/auth/callback");
  const isPublicApi =
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/api/webhooks/") ||
    pathname.startsWith("/api/exchange-rate");

  // Skip remote auth verification for public webhook/cron/callback/setup routes
  if (
    isPublicApi ||
    pathname.startsWith("/set-password") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/auth/callback")
  ) {
    return NextResponse.next({ request });
  }

  // Fast-path: if visiting /login with no Supabase auth cookie, skip remote round-trip
  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));

  if (!hasAuthCookie && isAuthPage) {
    return NextResponse.next({ request });
  }

  if (!hasAuthCookie && !pathname.startsWith("/api/")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  let supabaseResponse = NextResponse.next({ request });

  const { url, publishableKey } = getPublicSupabaseEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isAuthPage && !pathname.startsWith("/api/")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  if (user && isAuthPage) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  return supabaseResponse;
}
