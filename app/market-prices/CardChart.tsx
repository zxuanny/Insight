"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { dayLabel } from "../ui/dates";
import { useReducedMotion } from "../ui/useReducedMotion";

export type ChartPoint = { date: string; price: number };
type Row = { t: number; date: string; price: number };

const toMs = (isoDay: string) => Date.parse(`${isoDay}T00:00:00Z`);
function ChartTip({ active, payload, where, fmtDay }: { active?: boolean; payload?: readonly { payload?: Row }[]; where: string; fmtDay: (d: string) => string }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <div className="rounded-md bg-espresso px-2.5 py-1.5 text-xs text-ivory shadow-lg">
      {fmtDay(row.date)} · <b className="font-semibold">RM {row.price.toFixed(2)}</b>
      <span className="block text-espresso-muted">{where}</span>
    </div>
  );
}

/**
 * Card chart: only the days that were actually surveyed, joined by a smooth
 * monotone curve, with a light fill. Dates sit on a calendar axis. The y axis
 * spans the price range plus ~5% of the price above and below, so small moves
 * show without being blown up. Draws in on load unless reduced motion is set.
 */
export default function CardChart({
  points,
  color,
  where,
  label,
}: {
  points: ChartPoint[];
  /** Trend colour: rise, fall or flat. */
  color: string;
  /** "national median" or the state name, for the tooltip. */
  where: string;
  /** Text summary for screen readers. */
  label: string;
}) {
  const reduced = useReducedMotion();
  const { lang, t } = useI18n();
  const fmtDay = (d: string) => dayLabel(d, lang);
  const data: Row[] = points.map((p) => ({ t: toMs(p.date), date: p.date, price: p.price }));
  if (data.length === 0) return <div className="flex h-[120px] items-center text-sm text-muted">{t("chart.noData")}</div>;

  const lo = Math.min(...data.map((d) => d.price));
  const hi = Math.max(...data.map((d) => d.price));
  const lastIndex = data.length - 1;

  return (
    <div className="h-[120px] w-full" role="group" aria-roledescription={t("chart.roledesc")} aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 8 }}>
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} hide />
          <YAxis domain={[lo * 0.95, hi * 1.05]} hide />
          <Tooltip
            content={({ active, payload }) => (
              <ChartTip active={active} payload={payload as unknown as readonly { payload?: Row }[]} where={where} fmtDay={fmtDay} />
            )}
            cursor={{ stroke: "#2B1D14", strokeOpacity: 0.2, strokeDasharray: "3 3" }}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="price"
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.12}
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === lastIndex ? (
                <circle key="last" cx={p.cx} cy={p.cy} r={3.5} fill={color} stroke="#fff" strokeWidth={1.5} />
              ) : (
                <g key={p.index} />
              )
            }
            activeDot={{ r: 4.5, fill: color, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={!reduced}
            animationDuration={600}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
