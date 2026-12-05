import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session cookie on every matched request (per the
 * @supabase/ssr guide) and reports the signed-in user and whether they have
 * a profiles row yet. Without the env vars it does nothing.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { response, userId: null, hasProfile: false };

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() (not getSession()) re-checks the token with Supabase Auth.
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;
  let hasProfile = false;
  if (userId) {
    const { data: row } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
    hasProfile = !!row;
  }
  return { response, userId, hasProfile };
}
