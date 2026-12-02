"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { useTheme } from "@/lib/theme";

/** Sun / moon button: light and dark theme (prototype .themebtn). */
export default function ThemeSwitch() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark";
  const label = t(dark ? "theme.toLight" : "theme.toDark");
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line-strong bg-surface text-ink hover:bg-hover min-[761px]:h-10 min-[761px]:w-10"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        {dark ? (
          <path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
          </>
        )}
      </svg>
    </button>
  );
}
