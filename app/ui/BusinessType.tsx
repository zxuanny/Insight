"use client";

import type { RaiseVerdict } from "@/lib/costing/calc";
import type { BusinessType } from "@/lib/costing/types";

/** Business type names, English and Bahasa Melayu. */
export const BUSINESS_LABEL: Record<BusinessType, { en: string; ms: string }> = {
  sme: { en: "Independent shop (SME)", ms: "Kedai bebas (PKS)" },
  franchise: { en: "Franchise outlet", ms: "Outlet francais" },
};

/** Shown wherever HQ prices appear. HQ prices are never presented as rules:
 *  the owner decides. */
export const HQ_NOTE = {
  en: "HQ prices are recommendations. Check your franchise agreement before changing prices.",
  ms: "Harga HQ hanyalah cadangan. Semak perjanjian francais anda sebelum menukar harga.",
} as const;

/** "Can I raise my price?" results. */
export const VERDICT_LABEL: Record<RaiseVerdict, { en: string; ms: string }> = {
  no_change: { en: "No change needed", ms: "Tiada perubahan diperlukan" },
  room_to_raise: { en: "Room to raise", ms: "Ada ruang untuk naikkan harga" },
  raise_carefully: {
    en: "Raise carefully (above HQ recommendation)",
    ms: "Naikkan dengan berhati-hati (melebihi cadangan HQ)",
  },
  talk_to_hq: { en: "Talk to HQ about supply costs first", ms: "Bincang kos bekalan dengan HQ dahulu" },
};

/** Chip colours: green fine, yellow care, red act on costs, grey nothing to do. */
export const VERDICT_TONE: Record<RaiseVerdict, string> = {
  no_change: "bg-line text-muted",
  room_to_raise: "bg-gain-soft text-gain-strong",
  raise_carefully: "bg-butter-soft text-[#7a5310]",
  talk_to_hq: "bg-loss-soft text-loss",
};

export function HqNote({ lang = "both" }: { lang?: "en" | "ms" | "both" }) {
  return (
    <p className="text-xs text-muted">
      {lang !== "ms" && <span lang="en">{HQ_NOTE.en}</span>}
      {lang === "both" && <br />}
      {lang !== "en" && <span lang="ms">{HQ_NOTE.ms}</span>}
    </p>
  );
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
  return (
    <div className="grid grid-cols-1 gap-2 sm:inline-grid sm:grid-cols-2" role="group" aria-labelledby={labelledBy}>
      {(["sme", "franchise"] as const).map((t) => {
        const on = value === t;
        return (
          <button
            key={t}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(t)}
            className={`flex min-h-10 flex-col items-start rounded-md border px-3.5 py-2 text-left transition-colors ${
              on ? "border-crust bg-crust text-white" : "border-line-strong bg-surface text-ink hover:bg-crust-soft"
            }`}
          >
            <span className="text-sm font-medium">{BUSINESS_LABEL[t].en}</span>
            <span lang="ms" className={`text-xs ${on ? "text-white/85" : "text-muted"}`}>
              {BUSINESS_LABEL[t].ms}
            </span>
          </button>
        );
      })}
    </div>
  );
}
