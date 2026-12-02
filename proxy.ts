import { NextResponse, type NextRequest } from "next/server";

/**
 * Demo sign-in gate (Next.js 16 "proxy", formerly middleware).
 * Pages need the demo session cookie, otherwise they redirect to /login.
 * /api routes, /login and static files are not matched, so they keep working.
 * This is an optimistic check for a demo, not real authentication.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.get("lakulaba_session")?.value === "demo") return NextResponse.next();
  const url = request.nextUrl.clone();
  // Keep the page and its query (e.g. /products?tab=ai) so sign-in can return to it.
  const from = request.nextUrl.pathname + request.nextUrl.search;
  url.pathname = "/login";
  url.search = "";
  if (from !== "/") url.searchParams.set("next", from);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/products/:path*", "/market-prices/:path*", "/settings/:path*", "/reports/:path*"],
};
