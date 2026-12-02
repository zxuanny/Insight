"use client";

import type { Priority } from "@/lib/costing/calc";
import { useI18n } from "@/lib/i18n/I18nProvider";

const TONE: Record<Priority, string> = {
  high: "bg-loss-soft text-loss",
  medium: "bg-butter-soft text-[#7a5310]",
  good: "bg-gain-soft text-gain-strong",
};

/** High (red) / Medium (amber) / Good (green). The words carry the meaning,
 *  so colour is never the only signal. */
export default function PriorityPill({
  priority,
  target,
  warn,
}: {
  priority: Priority | null;
  /** Margin target and warning threshold, for the screen-reader sentence. */
  target: number;
  warn: number;
}) {
  const { t } = useI18n();
  if (!priority) return null;
  return (
    <span
      className={`chip px-2 py-0.5 text-xs font-semibold ${TONE[priority]}`}
      title={t(`prio.sr.${priority}` as "prio.sr.high", { target, warn })}
    >
      {t(`prio.${priority}` as "prio.high")}
      <span className="sr-only">. {t(`prio.sr.${priority}` as "prio.sr.high", { target, warn })}</span>
    </span>
  );
}
