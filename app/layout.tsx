import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Sans } from "next/font/google";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import AppHeader from "./AppHeader";
import SkipLink from "./SkipLink";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Display face, page titles only.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600"],
});

export const metadata: Metadata = {
  title: "LakuLaba",
  description:
    "LakuLaba: product costing, profit margins and ingredient market prices for small bakeries and cafés in Malaysia.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plexSans.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <I18nProvider>
          <SkipLink />
          <AppHeader />
          <main id="main" className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
            {children}
          </main>
        </I18nProvider>
      </body>
    </html>
  );
}
