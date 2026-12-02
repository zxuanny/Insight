"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/dictionary";

const LINKS: { href: string; label: MessageKey }[] = [
  { href: "/products", label: "nav.products" },
  { href: "/market-prices", label: "nav.market" },
];

export default function NavLinks() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")}>
      <ul className="flex gap-1 text-sm">
        {LINKS.map((l) => {
          const active = pathname === l.href;
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`block rounded-md px-3 py-2.5 font-medium sm:py-1.5 transition-colors ${
                  active ? "bg-crust-soft text-crust-dark" : "text-muted hover:bg-cream hover:text-ink"
                }`}
              >
                {t(l.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
