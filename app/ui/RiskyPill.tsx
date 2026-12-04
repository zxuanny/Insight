"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";

/** Amber outlined pill: on target today, but with a warning sign. */
export default function RiskyPill() {
  const { t } = useI18n();
  return (
    <span className="pill pill-risky" title={t("risk.sr")}>
      {t("risk.pill")}
      <span className="sr-only">. {t("risk.sr")}</span>
    </span>
  );
}
