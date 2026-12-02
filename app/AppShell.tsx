"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { endDemoSession, getEmailServerSnapshot, getEmailSnapshot, subscribeEmail } from "@/lib/auth/demo";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import ShopName from "./ShopName";
import LanguageSwitch from "./ui/LanguageSwitch";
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
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  costing: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
    </>
  ),
  advisor: (
    <>
      <path d="M12 3.5l1.9 4.9 4.9 1.9-4.9 1.9L12 17.1l-1.9-4.9-4.9-1.9 4.9-1.9z" />
      <path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
    </>
  ),
  whatif: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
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
      <path d="M6 3.5h8l4 4v13H6z" />
      <path d="M14 3.5v4h4" />
      <path d="M9 17v-3M12 17v-5M15 17v-2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  signout: (
    <>
      <path d="M14 4.5h4.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H14" />
      <path d="M10 8l-4 4 4 4M6 12h9" />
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
      strokeWidth="1.8"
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
  "pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-espresso px-2.5 py-1.5 text-xs font-medium text-cream shadow-lg min-[761px]:max-[1024px]:group-hover:block min-[761px]:max-[1024px]:group-focus-visible:block";
const ITEM =
  "group relative flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors min-[761px]:max-[1024px]:justify-center min-[761px]:max-[1024px]:px-0";

function NavList({ tab, onNavigate }: { tab: Tab; onNavigate: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")}>
      <ul className="flex flex-col gap-1">
        {ITEMS.map((it) => {
          const on = it.active(pathname, tab);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                onClick={onNavigate}
                aria-current={on ? "page" : undefined}
                className={`${ITEM} ${on ? "bg-crust-soft text-crust-dark" : "text-muted hover:bg-cream hover:text-ink"}`}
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

  function signOut() {
    onNavigate();
    endDemoSession();
    router.replace("/login");
  }

  return (
    <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
      <div className={`${railHide} flex flex-col gap-3`}>
        <ShopName />
        <p className="text-xs leading-relaxed text-muted">{t("side.note")}</p>
      </div>
      <div className="min-[761px]:max-[1024px]:[&>div]:flex-col">
        <LanguageSwitch />
      </div>
      {email && (
        <p className={`${railHide} truncate text-xs text-muted`} title={t("user.signedInAs", { email })}>
          {email}
        </p>
      )}
      <button
        type="button"
        onClick={signOut}
        className={`${ITEM} text-muted hover:bg-cream hover:text-ink`}
      >
        <Icon name="signout" />
        <span className={LABEL}>{t("user.signOut")}</span>
        <span aria-hidden="true" className={TOOLTIP}>
          {t("user.signOut")}
        </span>
      </button>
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

  if (pathname === "/login") {
    return (
      <main id="main" className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
    );
  }

  return (
    <div className="flex min-w-0 flex-1">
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
        className={`print:hidden fixed inset-y-0 left-0 z-50 flex w-[272px] max-w-[85vw] flex-col gap-5 overflow-y-auto border-r border-line bg-surface px-3 py-4 transition-[transform,visibility] duration-200 motion-reduce:transition-none max-[760px]:shadow-xl min-[761px]:sticky min-[761px]:top-0 min-[761px]:h-screen min-[761px]:w-[76px] min-[761px]:translate-x-0 min-[761px]:self-start min-[761px]:visible min-[761px]:overflow-visible min-[1025px]:w-[244px] ${
          open ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-1 min-[761px]:max-[1024px]:justify-center">
          <Link
            href="/"
            onClick={close}
            aria-label={t("app.homeLabel")}
            className="flex min-h-11 items-center gap-2.5 rounded-md"
          >
            <Logo size={36} />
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
            className="flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-cream hover:text-ink min-[761px]:hidden"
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
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface px-3 min-[761px]:hidden print:hidden">
          <button
            ref={menuBtn}
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t("side.open")}
            aria-expanded={open}
            aria-controls="sidebar"
            className="flex h-11 w-11 items-center justify-center rounded-md text-ink hover:bg-cream"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <Link href="/" aria-label={t("app.homeLabel")} className="flex min-h-11 items-center gap-2 rounded-md">
            <Logo size={30} />
            <Wordmark by={t("brand.by")} />
          </Link>
          <div className="ml-auto">
            <LanguageSwitch />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-6 sm:px-6 sm:py-10 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
