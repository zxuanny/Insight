import { NextResponse, type NextRequest } from "next/server";
import { SCALE_PATH } from "./lib/auth/account";
import { updateSession } from "./lib/supabase/proxy";

/**
 * Sign-in gate (Next.js 16 "proxy", formerly middleware).
 * A page opens only with a Supabase session; otherwise it redirects to
 * /login (or, for "/", to /welcome). Accounts without a profiles row are sent
 * to the business type step first.
 * /api routes, /login, /signup and static files are not matched.
 */
export async function proxy(request: NextRequest) {
  const { response, userId, hasProfile } = await updateSession(request);
  const path = request.nextUrl.pathname;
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

  if (!userId) {
    // A first visit to the site opens the public landing page.
    if (path === "/") {
      url.pathname = "/welcome";
      return redirect();
    }
    url.pathname = "/login";
    if (from !== "/" && path !== SCALE_PATH) url.searchParams.set("next", from);
    return redirect();
  }
  if (!hasProfile && path !== SCALE_PATH) {
    url.pathname = SCALE_PATH;
    return redirect();
  }
  return response;
}

export const config = {
  matcher: ["/", "/products/:path*", "/market-prices/:path*", "/settings/:path*", "/reports/:path*", "/signup/business-type"],
};
