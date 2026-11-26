"use client";

import { useId, useState } from "react";
import { TARGET_MAX_PCT, TARGET_MIN_PCT, isValidTarget } from "@/lib/costing/calc";
import { parseNum } from "./format";

/** The one "Healthy margin target" setting. While the user types, only the
 *  draft changes (with a warning if it is invalid). The value is saved
 *  (localStorage, via onChange) only on Enter or when the field loses focus,
 *  and only if it is valid; an invalid value on blur goes back to the saved
 *  target. Pills, bars, tiles, the legend, the homepage headline and the
 *  advice all read the saved value. */
export default function TargetSetting({
  value,
  onChange,
  label = "Healthy margin target (%)",
}: {
  value: number;
  onChange: (pct: number) => void;
  label?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  const errId = useId();
  const n = parseNum(draft);
  const valid = isValidTarget(n);

  /** Save the draft if it is a valid target and differs from the saved value. */
  function commit() {
    if (isValidTarget(n) && n !== value) onChange(n);
  }

  return (
    <label className="field-label">
      {label}
      <input
        className="field w-24 text-right"
        inputMode="decimal"
        value={draft}
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : errId}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        onBlur={() => {
          if (valid) commit();
          else setDraft(String(value));
        }}
      />
      {!valid && (
        <span id={errId} className="text-loss">
          Enter {TARGET_MIN_PCT}–{TARGET_MAX_PCT}%. Still using {value}%.
        </span>
      )}
    </label>
  );
}
