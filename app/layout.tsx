import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import NavLinks from "./NavLinks";
import ShopName from "./ShopName";
import Logo from "./ui/Logo";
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
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-10 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm"
        >
          Skip to content
        </a>
        <header className="border-b border-line bg-surface/70">
          <div className="mx-auto flex w-full max-w-[1100px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-3.5 sm:px-6">
            <Link href="/" className="flex min-h-10 items-center gap-3 rounded-md" aria-label="LakuLaba home">
              <Logo />
              <span className="flex flex-col">
                <span className="text-lg font-semibold leading-tight tracking-tight">LakuLaba</span>
                <span className="text-xs leading-tight text-muted" lang="ms">
                  Kos &amp; untung kedai anda
                </span>
              </span>
            </Link>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <ShopName />
              <NavLinks />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </main>
      </body>
    </html>
  );
}
