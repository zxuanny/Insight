"use client";

import { useId, useState } from "react";
import { TARGET_MAX_PCT, TARGET_MIN_PCT, isValidTarget } from "@/lib/costing/calc";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Translate } from "@/lib/i18n/I18nProvider";
import { parseNum } from "./format";

/** Why a typed target is refused, or null if it is fine. */
function targetProblem(draft: string, t: Translate): string | null {
  if (draft.trim() === "") return t("target.empty");
  const n = parseNum(draft);
  if (n === null) return t("target.nan");
  if (n <= 0) return t("target.low");
  if (n > TARGET_MAX_PCT) return t("target.high", { max: TARGET_MAX_PCT });
  if (!isValidTarget(n)) return t("target.range", { min: TARGET_MIN_PCT, max: TARGET_MAX_PCT });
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
  label,
}: {
  value: number;
  onChange: (pct: number) => void;
  label?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  // Set when an invalid value was typed and the field was left.
  const [rejected, setRejected] = useState<string | null>(null);
  const errId = useId();
  const { t } = useI18n();
  const problem = targetProblem(draft, t);
  const n = parseNum(draft);

  /** Save the draft if it is a valid target and differs from the saved value. */
  function commit() {
    if (problem === null && n !== null && n !== value) onChange(n);
  }

  const message = problem
    ? `${problem} ${t("target.still", { value })}`
    : rejected
      ? `${t("target.notSaved", { text: rejected })} ${t("target.still", { value })}`
      : null;

  return (
    <label className="field-label">
      {label ?? t("target.label")}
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
