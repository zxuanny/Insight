"use client";

import type { RaiseVerdict } from "@/lib/costing/calc";
import type { BusinessType } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Chip colours: green fine, yellow care, red act on costs, grey nothing to do. */
export const VERDICT_TONE: Record<RaiseVerdict, string> = {
  no_change: "bg-line text-muted",
  room_to_raise: "bg-gain-soft text-gain-strong",
  raise_carefully: "bg-butter-soft text-[#7a5310]",
  talk_to_hq: "bg-loss-soft text-loss",
};

/** Shown wherever HQ prices appear. HQ prices are never presented as rules:
 *  the owner decides. */
export function HqNote() {
  const { t } = useI18n();
  return <p className="text-xs text-muted">{t("hq.note")}</p>;
}

/** Two-button choice: SME or franchise outlet, each with its BM name. */
export function BusinessTypePicker({
  value,
  onChange,
  labelledBy,
}: {
  /** Undefined = not chosen yet (nothing pressed). */
  value: BusinessType | undefined;
  onChange: (t: BusinessType) => void;
  labelledBy: string;
}) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-2 sm:inline-grid sm:grid-cols-2" role="group" aria-labelledby={labelledBy}>
      {(["sme", "franchise"] as const).map((k) => {
        const on = value === k;
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(k)}
            className={`flex min-h-10 flex-col items-start rounded-md border px-3.5 py-2 text-left transition-colors ${
              on ? "border-crust bg-crust text-white" : "border-line-strong bg-surface text-ink hover:bg-crust-soft"
            }`}
          >
            <span className="text-sm font-medium">{t(k === "sme" ? "biz.sme" : "biz.franchise")}</span>
          </button>
        );
      })}
    </div>
  );
}
