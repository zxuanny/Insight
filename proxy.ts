import { NextResponse, type NextRequest } from "next/server";
import { ONBOARDING_COOKIE, ONBOARDING_PENDING, SCALE_PATH, SESSION_COOKIE, SESSION_VALUE } from "./lib/auth/demo";
import { updateSession } from "./lib/supabase/proxy";

/**
 * Sign-in gate (Next.js 16 "proxy", formerly middleware).
 * A page opens with a Supabase session (real account) or the local demo
 * cookie; otherwise it redirects to /login (or, for "/", to /welcome).
 * Accounts without a profiles row, and demo sign-ups with the onboarding
 * cookie, are sent to the business type step first.
 * /api routes, /login, /signup and static files are not matched.
 */
export async function proxy(request: NextRequest) {
  const { response, userId, hasProfile } = await updateSession(request);
  const path = request.nextUrl.pathname;
  const demo = request.cookies.get(SESSION_COOKIE)?.value === SESSION_VALUE;
  const scalePending = userId ? !hasProfile : request.cookies.get(ONBOARDING_COOKIE)?.value === ONBOARDING_PENDING;
  const url = request.nextUrl.clone();
  // Keep the page and its query (e.g. /products?tab=ai) so sign-in can return to it.
  const from = path + request.nextUrl.search;
  url.search = "";

  // Redirects carry the refreshed Supabase cookies with them.
  const redirect = () => {
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!userId && !demo) {
    // A first visit to the site opens the public landing page.
    if (path === "/") {
      url.pathname = "/welcome";
      return redirect();
    }
    url.pathname = "/login";
    if (from !== "/" && path !== SCALE_PATH) url.searchParams.set("next", from);
    return redirect();
  }
  if (scalePending && path !== SCALE_PATH) {
    url.pathname = SCALE_PATH;
    return redirect();
  }
  return response;
}

export const config = {
  matcher: ["/", "/products/:path*", "/market-prices/:path*", "/settings/:path*", "/reports/:path*", "/signup/business-type"],
};
