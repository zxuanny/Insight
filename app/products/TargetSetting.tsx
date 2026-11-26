"use client";

import { useEffect, useId, useRef, useState } from "react";
import { TARGET_MAX_PCT, TARGET_MIN_PCT, isValidTarget } from "@/lib/costing/calc";
import { parseNum } from "./format";

/** Typing pause after which a valid value is saved. */
const SAVE_DELAY_MS = 600;

/** The one "Healthy margin target" setting. While the user types, only the
 *  draft changes (with a warning if it is invalid). The value is saved
 *  (localStorage, via onChange) when they finish: on blur, on Enter, or after
 *  a 600 ms pause, and only if it is valid. Pills, bars, tiles, the legend,
 *  the homepage headline and the advice all read the saved value. */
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
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const n = parseNum(draft);
  const valid = isValidTarget(n);

  function cancelPending() {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }

  /** Save `text` if it is a valid target and differs from the saved value. */
  function commit(text: string) {
    cancelPending();
    const next = parseNum(text);
    if (isValidTarget(next) && next !== value) onChange(next);
  }

  // Drop a pending save if the field goes away.
  useEffect(() => cancelPending, []);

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
          const text = e.target.value;
          setDraft(text);
          cancelPending();
          if (isValidTarget(parseNum(text))) {
            timer.current = setTimeout(() => commit(text), SAVE_DELAY_MS);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(draft);
        }}
        onBlur={() => {
          if (valid) commit(draft);
          else {
            cancelPending();
            setDraft(String(value));
          }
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
