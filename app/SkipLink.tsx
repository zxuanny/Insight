"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";

export default function SkipLink() {
  const { t } = useI18n();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-10 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm"
    >
      {t("app.skip")}
    </a>
  );
}
