import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_VALUE } from "@/lib/auth/demo";
import Landing from "./Landing";

export const metadata = {
  title: "LakuLaba — Your menu analyzed, your profit optimized",
  description:
    "AI-powered menu costing, profit advice and ingredient price tracking for Malaysian F&B businesses: hawker stalls, kedai makan, cafés and franchise outlets.",
};

/** Public landing page. Signed-out visits to "/" are redirected here by
 *  proxy.ts; signed-in visitors see "Go to dashboard" instead of sign-up. */
export default async function WelcomePage() {
  const signedIn = (await cookies()).get(SESSION_COOKIE)?.value === SESSION_VALUE;
  return <Landing signedIn={signedIn} />;
}
