"use client";

import { useId, useState } from "react";
import { TARGET_MAX_PCT, TARGET_MIN_PCT, isValidTarget } from "@/lib/costing/calc";
import { parseNum } from "./format";

const MSG = {
  en: {
    empty: "Enter a margin target.",
    nan: "The margin target must be a number.",
    low: "The margin target must be more than 0%.",
    high: `The margin target must be ${TARGET_MAX_PCT}% or less.`,
    range: `Enter ${TARGET_MIN_PCT}–${TARGET_MAX_PCT}%.`,
    still: (v: number) => `Still using ${v}%.`,
    notSaved: (s: string) => `“${s}” was not saved.`,
  },
  ms: {
    empty: "Masukkan sasaran margin.",
    nan: "Sasaran margin mesti nombor.",
    low: "Sasaran margin mesti lebih daripada 0%.",
    high: `Sasaran margin mesti ${TARGET_MAX_PCT}% atau kurang.`,
    range: `Masukkan ${TARGET_MIN_PCT}–${TARGET_MAX_PCT}%.`,
    still: (v: number) => `Masih guna ${v}%.`,
    notSaved: (s: string) => `“${s}” tidak disimpan.`,
  },
} as const;

/** Why a typed target is refused, or null if it is fine. */
function targetProblem(draft: string, m: (typeof MSG)[keyof typeof MSG]): string | null {
  if (draft.trim() === "") return m.empty;
  const n = parseNum(draft);
  if (n === null) return m.nan;
  if (n <= 0) return m.low;
  if (n > TARGET_MAX_PCT) return m.high;
  if (!isValidTarget(n)) return m.range;
  return null;
}

/** The one "Healthy margin target" setting. While the user types, only the
 *  draft changes, with a warning that says what is wrong (empty, text, 0 or
 *  negative, above 94). The value is saved (localStorage, via onChange) only
 *  on Enter or when the field loses focus, and only if it is valid. An invalid
 *  value on blur goes back to the saved target and a short "not saved" note
 *  stays, so the change is never silently dropped. Pills, bars, tiles, the
 *  legend, the homepage headline and the advice all read the saved value. */
export default function TargetSetting({
  value,
  onChange,
  label = "Healthy margin target (%)",
  lang = "en",
}: {
  value: number;
  onChange: (pct: number) => void;
  label?: string;
  /** Language of the warning (the Pricing advice tab can be in BM). */
  lang?: "en" | "ms";
}) {
  const [draft, setDraft] = useState(String(value));
  // Set when an invalid value was typed and the field was left.
  const [rejected, setRejected] = useState<string | null>(null);
  const errId = useId();
  const m = MSG[lang];
  const problem = targetProblem(draft, m);
  const n = parseNum(draft);

  /** Save the draft if it is a valid target and differs from the saved value. */
  function commit() {
    if (problem === null && n !== null && n !== value) onChange(n);
  }

  const message = problem
    ? `${problem} ${m.still(value)}`
    : rejected
      ? `${m.notSaved(rejected)} ${m.still(value)}`
      : null;

  return (
    <label className="field-label">
      {label}
      <input
        className="field w-24 text-right"
        inputMode="decimal"
        value={draft}
        aria-invalid={!!problem}
        aria-describedby={message ? errId : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          setRejected(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        onBlur={() => {
          if (!problem) commit();
          else {
            setRejected(draft);
            setDraft(String(value));
          }
        }}
      />
      {message && (
        <span id={errId} role="alert" className="max-w-[16rem] text-loss">
          {message}
        </span>
      )}
    </label>
  );
}
