"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Browser tab title in the app language, for the page (and Products tab)
 *  that is open. The server sends an English title for the first paint; this
 *  replaces it as soon as the page is interactive and on every language or
 *  page change. */
function titleKey(path: string, tab: string | null): MessageKey | null {
  switch (path) {
    case "/welcome":
      return "title.welcome";
    case "/login":
      return "title.login";
    case "/signup":
      return "title.signup";
    case "/signup/business-type":
      return "title.businessType";
    case "/":
      return "title.dashboard";
    case "/products":
      return tab === "ai" ? "title.advisor" : tab === "whatif" ? "title.whatif" : "title.costing";
    case "/market-prices":
      return "title.market";
    case "/reports":
      return "title.reports";
    case "/settings":
      return "title.settings";
    default:
      return null;
  }
}

export default function TitleSync() {
  const { t } = useI18n();
  const key = titleKey(usePathname(), useSearchParams().get("tab"));
  useEffect(() => {
    if (!key) return;
    const title = t(key);
    // Next and React also write the page's (English) metadata title, sometimes
    // after this effect runs. Keep ours on top whenever the <title> changes.
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [key, t]);
  return null;
}
