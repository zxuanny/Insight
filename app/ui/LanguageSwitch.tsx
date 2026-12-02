"use client";

import { LANGS } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** The one EN / BM switch. Applies to the whole app and is saved. */
export default function LanguageSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      className="inline-flex overflow-hidden rounded-md border border-line-strong"
      role="group"
      aria-label={t("lang.switchLabel")}
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          aria-label={l === "en" ? "English" : "Bahasa Melayu"}
          onClick={() => setLang(l)}
          className={`min-h-10 px-3 py-1.5 text-sm font-medium transition-colors sm:min-h-0 ${
            lang === l ? "bg-crust text-white" : "bg-surface text-ink hover:bg-crust-soft"
          }`}
        >
          {l === "en" ? "EN" : "BM"}
        </button>
      ))}
    </div>
  );
}
