"use client";

import LanguageSwitch from "./LanguageSwitch";
import ThemeSwitch from "./ThemeSwitch";

/** Dark-mode button and the EN/BM switch, side by side. */
export default function Preferences() {
  return (
    <div className="flex items-center gap-2.5">
      <ThemeSwitch />
      <LanguageSwitch />
    </div>
  );
}
