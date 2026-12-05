import type { Metadata } from "next";
import { Fraunces, Fredoka, IBM_Plex_Sans } from "next/font/google";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import AppShell from "./AppShell";
import { ToastProvider } from "./ui/Toast";
import SkipLink from "./SkipLink";
import AccountSync from "./ui/AccountSync";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Rounded brand face: the "LakuLaba" name and the landing page headings.
const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

// Display face, page titles only.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "LakuLaba",
  description:
    "LakuLaba: product costing, profit margins and ingredient market prices for small Malaysian restaurants and kedai makan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plexSans.variable} ${fraunces.variable} ${fredoka.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <I18nProvider>
          <SkipLink />
          <AccountSync />
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
