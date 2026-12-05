import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import Landing from "./Landing";

export const metadata = {
  title: "LakuLaba — Your menu analyzed, your profit optimized",
  description:
    "AI-powered menu costing, profit advice and ingredient price tracking for Malaysian F&B businesses: hawker stalls, kedai makan, cafés and franchise outlets.",
};

/** Reads the Supabase session at request time, so it must sit inside Suspense
 *  (Cache Components): the signed-out page is the prerendered shell and this
 *  streams in with the right buttons for the visitor. */
async function LandingForVisitor() {
  return <Landing signedIn={await hasAccountUser()} />;
}

/** A Supabase account is signed in (checked with Supabase Auth). */
async function hasAccountUser(): Promise<boolean> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return false;
  try {
    const { data } = await (await supabaseServer()).auth.getUser();
    return !!data.user;
  } catch {
    return false;
  }
}

/** Public landing page. Signed-out visits to "/" are redirected here by
 *  proxy.ts; signed-in visitors see "Go to dashboard" instead of sign-up. */
export default function WelcomePage() {
  return (
    <Suspense fallback={<Landing signedIn={false} />}>
      <LandingForVisitor />
    </Suspense>
  );
}
