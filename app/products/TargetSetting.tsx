"use client";

import { useId, useState } from "react";
import { TARGET_MAX_PCT, TARGET_MIN_PCT, isValidTarget } from "@/lib/costing/calc";
import { parseNum } from "./format";

/** The one "Healthy margin target" setting. Every valid value typed is saved
 *  straight away (localStorage, via onChange); pills, bars, tiles, the
 *  legend, the homepage headline and the advice all read it. */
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

  return (
    <label className="field-label">
      {label}
      <input
        className="field w-24 text-right"
        inputMode="decimal"
        value={draft}
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : errId}
        onChange={(e) => {
          setDraft(e.target.value);
          const next = parseNum(e.target.value);
          if (isValidTarget(next)) onChange(next);
        }}
        onBlur={() => {
          if (!valid) setDraft(String(value));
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
