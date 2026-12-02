"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/I18nProvider";
import NavLinks from "./NavLinks";
import ShopName from "./ShopName";
import LanguageSwitch from "./ui/LanguageSwitch";
import Logo from "./ui/Logo";
import UserMenu from "./UserMenu";

/** Top bar: brand, shop name, pages, language switch and the signed-in user.
 *  Not shown on the sign-in page, which has its own card. */
export default function AppHeader() {
  const pathname = usePathname();
  const { t } = useI18n();
  if (pathname === "/login") return null;
  return (
    <header className="border-b border-line bg-surface/70">
      <div className="mx-auto flex w-full max-w-[1100px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex min-h-10 items-center gap-3 rounded-md" aria-label={t("app.homeLabel")}>
          <Logo />
          <span className="flex flex-col">
            <span className="text-lg font-semibold leading-tight tracking-tight">{t("app.name")}</span>
            <span className="text-xs leading-tight text-muted">{t("app.tagline")}</span>
          </span>
        </Link>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <ShopName />
          <NavLinks />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <LanguageSwitch />
            <UserMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
