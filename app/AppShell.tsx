"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { getEmailServerSnapshot, getEmailSnapshot, subscribeEmail } from "@/lib/auth/account";
import { signOutAll } from "@/lib/costing/cloud";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import AlertWatcher from "./AlertWatcher";
import TitleSync from "./TitleSync";
import ShopName from "./ShopName";
import Preferences from "./ui/Preferences";
import Logo, { Wordmark } from "./ui/Logo";

/*
 * Sidebar layout.
 *  > 1024px   full 244px sticky sidebar
 *  761-1024px 76px icon rail (labels hidden, tooltip on hover/focus)
 *  <= 760px   sticky top bar with a menu button; the sidebar is a drawer
 *             with an overlay (closes on link tap, overlay tap and Escape)
 */

type IconName = "dashboard" | "costing" | "advisor" | "whatif" | "market" | "reports" | "settings" | "signout";

const PATHS: Record<IconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="8" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" />
      <rect x="3.5" y="14.5" width="7" height="6" rx="1.5" />
    </>
  ),
  costing: (
    <>
      <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8.5h6M9 12h6" />
    </>
  ),
  advisor: (
    <>
      <path d="M9 18h6M10 21h4M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-.7c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z" />
    </>
  ),
  whatif: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  market: (
    <>
      <path d="M4 4v16h16" />
      <path d="M7.5 15l3.5-4 3 2.5 4.5-6" />
      <path d="M15.5 7.5H18.5v3" />
    </>
  ),
  reports: (
    <>
      <path d="M7 3.5h8l4 4v13H7z" />
      <path d="M15 3.5v4h4M10 17v-3M13 17v-5M16 17v-2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" />
    </>
  ),
  signout: (
    <>
      <path d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4M10 16l4-4-4-4M14 12H4" />
    </>
  ),
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

type Tab = string | null;

const ITEMS: { href: string; label: MessageKey; icon: IconName; active: (path: string, tab: Tab) => boolean }[] = [
  { href: "/", label: "nav.dashboard", icon: "dashboard", active: (p) => p === "/" },
  {
    href: "/products",
    label: "nav.costing",
    icon: "costing",
    active: (p, tab) => p === "/products" && tab !== "ai" && tab !== "whatif",
  },
  { href: "/products?tab=ai", label: "nav.advisor", icon: "advisor", active: (p, tab) => p === "/products" && tab === "ai" },
  {
    href: "/products?tab=whatif",
    label: "nav.whatif",
    icon: "whatif",
    active: (p, tab) => p === "/products" && tab === "whatif",
  },
  { href: "/market-prices", label: "nav.market", icon: "market", active: (p) => p === "/market-prices" },
  { href: "/reports", label: "nav.reports", icon: "reports", active: (p) => p === "/reports" },
  { href: "/settings", label: "nav.settings", icon: "settings", active: (p) => p === "/settings" },
];

/** Label: visible on desktop and in the drawer; in the icon rail it is read
 *  by screen readers and shown as a tooltip on hover or keyboard focus. */
const LABEL = "min-[761px]:max-[1024px]:sr-only";
const TOOLTIP =
  "pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-espresso px-2.5 py-1.5 text-xs font-medium text-ivory shadow-lg min-[761px]:max-[1024px]:group-hover:block min-[761px]:max-[1024px]:group-focus-visible:block";
const ITEM =
  "group relative flex min-h-12 w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-[15px] font-semibold transition-colors min-[761px]:min-h-11 min-[761px]:max-[1024px]:justify-center min-[761px]:max-[1024px]:px-0 min-[761px]:max-[1024px]:py-3";

function NavList({ tab, onNavigate }: { tab: Tab; onNavigate: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")} className="w-full">
      <ul className="flex flex-col gap-1">
        {ITEMS.map((it) => {
          const on = it.active(pathname, tab);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                onClick={onNavigate}
                aria-current={on ? "page" : undefined}
                className={`${ITEM} ${on ? "bg-crust-soft text-accent" : "text-muted hover:bg-hover hover:text-ink"}`}
              >
                <Icon name={it.icon} />
                <span className={LABEL}>{t(it.label)}</span>
                <span aria-hidden="true" className={TOOLTIP}>
                  {t(it.label)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The active item follows ?tab=, so "AI Profit Advisor" is highlighted when
 *  that tab is open. Reading the search needs a Suspense boundary; until it
 *  resolves the list is drawn from the path alone. */
function Nav({ onNavigate }: { onNavigate: () => void }) {
  return (
    <Suspense fallback={<NavList tab={null} onNavigate={onNavigate} />}>
      <NavWithTab onNavigate={onNavigate} />
    </Suspense>
  );
}

function NavWithTab({ onNavigate }: { onNavigate: () => void }) {
  const tab = useSearchParams().get("tab");
  return <NavList tab={tab} onNavigate={onNavigate} />;
}

function Footer({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const email = useSyncExternalStore(subscribeEmail, getEmailSnapshot, getEmailServerSnapshot);
  const railHide = "min-[761px]:max-[1024px]:hidden";

  async function signOut() {
    onNavigate();
    await signOutAll();
    router.replace("/login");
  }

  // Order as in the prototype: shop chip, Sign out, account, short note.
  return (
    <div className="mt-auto flex flex-col gap-3 text-[12.5px] text-muted min-[761px]:max-[1024px]:items-center">
      <div className={railHide}>
        <ShopName />
      </div>
      <button
        type="button"
        onClick={signOut}
        className="group relative inline-flex min-h-11 items-center gap-2 text-left text-sm font-semibold text-link hover:underline"
      >
        <Icon name="signout" />
        <span className={LABEL}>{t("user.signOut")}</span>
        <span aria-hidden="true" className={TOOLTIP}>
          {t("user.signOut")}
        </span>
      </button>
      {email && (
        <p className={`${railHide} truncate font-semibold text-ink`} title={t("user.signedInAs", { email })}>
          {email}
        </p>
      )}
      <p className={`${railHide} leading-relaxed`}>{t("side.note")}</p>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
  }

  // Escape closes the drawer and returns focus to the menu button; focus
  // moves into the drawer when it opens.
  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const btn = menuBtn.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const titleSync = (
    <Suspense fallback={null}>
      <TitleSync />
    </Suspense>
  );

  // Public landing page: its own header and footer, no sidebar.
  if (pathname === "/welcome") {
    return (
      <>
        {titleSync}
        {children}
      </>
    );
  }

  // Sign-in, prototype sign-up and the business scale step: no sidebar.
  if (pathname === "/login" || pathname === "/signup" || pathname.startsWith("/signup/")) {
    return (
      <main id="main" className="grid min-h-screen w-full flex-1 place-items-center p-6">
        {titleSync}
        {children}
      </main>
    );
  }

  return (
    <div className="flex min-w-0 flex-1">
      <AlertWatcher />
      {titleSync}
      {open && (
        <div
          aria-hidden="true"
          onClick={close}
          className="fixed inset-0 z-40 bg-espresso/45 min-[761px]:hidden print:hidden"
          data-testid="drawer-overlay"
        />
      )}

      <aside
        id="sidebar"
        className={`print:hidden fixed inset-y-0 left-0 z-50 flex w-[290px] max-w-[86vw] flex-col gap-6 overflow-y-auto border-r border-line bg-side px-4 py-[18px] transition-[transform,visibility] duration-200 motion-reduce:transition-none max-[760px]:shadow-xl min-[761px]:sticky min-[761px]:top-0 min-[761px]:h-screen min-[761px]:w-[76px] min-[761px]:items-center min-[761px]:px-2.5 min-[761px]:translate-x-0 min-[761px]:self-start min-[761px]:visible min-[761px]:overflow-visible min-[1025px]:w-[244px] min-[1025px]:items-stretch min-[1025px]:px-4 min-[1025px]:py-[22px] ${
          open ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2 px-1.5 min-[761px]:max-[1024px]:justify-center min-[761px]:max-[1024px]:px-0">
          <Link
            href="/welcome"
            onClick={close}
            aria-label={t("app.homeLabel")}
            className="flex min-h-11 items-center gap-[11px] rounded-md"
          >
            <Logo size={38} />
            <span className="min-[761px]:max-[1024px]:hidden">
              <Wordmark by={t("brand.by")} />
            </span>
          </Link>
          <button
            ref={closeBtn}
            type="button"
            onClick={() => {
              close();
              menuBtn.current?.focus();
            }}
            aria-label={t("side.close")}
            className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink min-[761px]:hidden"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <Nav onNavigate={close} />
        <Footer onNavigate={close} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b border-line bg-side px-3 py-2 min-[761px]:hidden print:hidden">
          <button
            ref={menuBtn}
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t("side.open")}
            aria-expanded={open}
            aria-controls="sidebar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line-strong text-ink hover:bg-hover"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <Link href="/welcome" onClick={close} aria-label={t("app.homeLabel")} className="flex min-h-11 min-w-0 items-center gap-[11px] rounded-md">
            <Logo size={32} />
            <span className="min-w-0 max-[380px]:hidden">
              <Wordmark by={t("brand.by")} size={19} showBy={false} />
            </span>
          </Link>
          <div className="ml-auto">
            <Preferences />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
          {/* Language switch, top right of the page like the prototype's top line. */}
          <div className="mb-4 hidden justify-end min-[761px]:flex print:hidden">
            <Preferences />
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
