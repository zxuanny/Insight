"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { dayLabel } from "./dates";

/**
 * Small price line on a real date axis.
 * - Dates are placed by calendar day, so a 10-day gap between weekly surveys
 *   takes 10 days of width instead of looking like one step.
 * - Drawn as steps: the price holds until the next survey, so no slope is
 *   invented for days nobody surveyed.
 * - The line starts at the first date with data; the window before it stays
 *   empty. The latest point gets a dot.
 * - Hover, tap/drag, or focus + arrow keys: a dot follows the survey days and
 *   a tooltip shows that day's date and price; the chart grows slightly while
 *   in use. The reading is also announced to screen readers.
 */
type Point = { date: string; price: number };

const DAY = 86_400_000;
const ZOOM = 1.3;
const toMs = (isoDay: string) => Date.parse(`${isoDay}T00:00:00Z`);

export default function Sparkline({
  history,
  windowStart,
  windowEnd,
  label,
  trendPct,
  width = 120,
  height = 32,
}: {
  history: Point[];
  /** First day of the chart window (YYYY-MM-DD). Defaults to the first point. */
  windowStart?: string;
  /** Last day of the chart window. Defaults to the last point. */
  windowEnd?: string;
  /** Text alternative for screen readers. */
  label: string;
  /** The change shown next to the line; sets its colour (rise orange-red,
   *  fall green, flat grey) so line and figure agree. */
  trendPct?: number | null;
  width?: number;
  height?: number;
}) {
  const { lang, t: tr } = useI18n();
  const fmtDay = (isoDay: string) => dayLabel(isoDay, lang);
  const [active, setActive] = useState<number | null>(null);
  const points = [...history].sort((a, b) => a.date.localeCompare(b.date));
  if (points.length === 0) return null;

  const pad = 4;
  const x0 = toMs(windowStart ?? points[0].date);
  const x1 = Math.max(toMs(windowEnd ?? points.at(-1)!.date), x0 + DAY);
  const prices = points.map((p) => p.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const span = hi - lo || 1;

  const xs = points.map((p) => pad + ((toMs(p.date) - x0) / (x1 - x0)) * (width - pad * 2));
  // Flat series sit in the middle.
  const ys = points.map((p) => (hi === lo ? height / 2 : pad + (1 - (p.price - lo) / span) * (height - pad * 2)));

  let d = `M${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) d += ` H${xs[i].toFixed(1)} V${ys[i].toFixed(1)}`;
  const lastI = points.length - 1;

  const t = trendPct == null ? 0 : Math.round(trendPct * 10);
  // Same values as --color-rise / --color-gain / --color-flat (all >= 3:1 on white).
  const color = t > 0 ? "#D9572B" : t < 0 ? "#2F7D4F" : "#948676";

  function nearest(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    let best = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - px) < Math.abs(xs[best] - px)) best = i;
    return best;
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const cur = active ?? lastI;
    const next =
      e.key === "ArrowLeft" ? Math.max(0, cur - 1)
      : e.key === "ArrowRight" ? Math.min(lastI, cur + 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? lastI
      : null;
    if (e.key === "Escape") setActive(null);
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    setActive(next);
  }

  const on = active !== null;
  const s = on ? ZOOM : 1;
  // The chart scales from its right edge, so map positions into scaled space.
  const tipLeft = on ? width - (width - xs[active]) * s : 0;
  const tipBottom = height + (height * (s - 1)) / 2 + 4;
  const reading = on ? `${fmtDay(points[active].date)}: RM ${points[active].price.toFixed(2)}` : "";

  return (
    <div
      className="relative shrink-0 touch-pan-y select-none rounded"
      style={{ width, height }}
      tabIndex={0}
      role="group"
      aria-roledescription={tr("chart.roledesc")}
      aria-label={`${label}. ${tr("chart.hint")}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        setActive(nearest(e));
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" || e.buttons) setActive(nearest(e));
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setActive(null);
      }}
      onClick={(e) => e.stopPropagation()}
      onFocus={() => setActive((a) => a ?? lastI)}
      onBlur={() => setActive(null)}
      onKeyDown={onKeyDown}
    >
      <div
        className={`spark-zoom h-full w-full origin-right transition-transform duration-200 ease-out ${on ? "relative z-10" : ""}`}
        style={{ transform: `scale(${s})` }}
      >
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="overflow-visible">
          {on && (
            <rect x={-2} y={-3} width={width + 4} height={height + 6} rx={4} fill="#fff" stroke="#EBE3D5" />
          )}
          <path d={d} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={xs[lastI]} cy={ys[lastI]} r="3" fill={color} stroke="#fff" strokeWidth="1.5" />
          {on && (
            <>
              <line x1={xs[active]} x2={xs[active]} y1={0} y2={height} stroke="#2B1D14" strokeOpacity="0.25" strokeDasharray="2 2" />
              <circle cx={xs[active]} cy={ys[active]} r="3.5" fill={color} stroke="#fff" strokeWidth="1.5" />
            </>
          )}
        </svg>
      </div>
      {on && (
        <div
          aria-hidden="true"
          className="tip -translate-x-1/2"
          style={{ left: Math.min(Math.max(tipLeft, 30), width + 10), bottom: tipBottom }}
        >
          {fmtDay(points[active].date)} · <b className="font-semibold">RM {points[active].price.toFixed(2)}</b>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {reading}
      </span>
    </div>
  );
}
