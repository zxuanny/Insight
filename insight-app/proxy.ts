import { NextResponse, type NextRequest } from "next/server";
import { ONBOARDING_COOKIE, ONBOARDING_PENDING, SCALE_PATH, SESSION_COOKIE, SESSION_VALUE } from "./lib/auth/demo";

/**
 * Demo sign-in gate (Next.js 16 "proxy", formerly middleware).
 * Pages need the demo session cookie, otherwise they redirect to /login
 * (or, for the site root "/", to the public landing page /welcome).
 * After the prototype sign-up, the business scale step must be finished
 * first: while the onboarding cookie is set, every app page redirects to it.
 * /api routes, /login, /signup and static files are not matched, so they keep
 * working. This is an optimistic check for a demo, not real authentication.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const signedIn = request.cookies.get(SESSION_COOKIE)?.value === SESSION_VALUE;
  const scalePending = request.cookies.get(ONBOARDING_COOKIE)?.value === ONBOARDING_PENDING;
  const url = request.nextUrl.clone();
  // Keep the page and its query (e.g. /products?tab=ai) so sign-in can return to it.
  const from = path + request.nextUrl.search;
  url.search = "";

  if (!signedIn) {
    // A first visit to the site opens the public landing page.
    if (path === "/") {
      url.pathname = "/welcome";
      return NextResponse.redirect(url);
    }
    url.pathname = "/login";
    if (from !== "/" && path !== SCALE_PATH) url.searchParams.set("next", from);
    return NextResponse.redirect(url);
  }
  if (scalePending && path !== SCALE_PATH) {
    url.pathname = SCALE_PATH;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/products/:path*", "/market-prices/:path*", "/settings/:path*", "/reports/:path*", "/signup/business-type"],
};
