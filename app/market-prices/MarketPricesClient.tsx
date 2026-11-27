"use client";

import { useState } from "react";
import type { HistoryPoint, Ingredient, MarketPricesData } from "./page";
import CardChart, { fmtDay } from "./CardChart";

const ALERT_THRESHOLD = 5; // percent
const DAILY_MIN_SURVEY_DAYS = 20; // of the last 30 days
const WEEK_DAYS = 7;
const DAY = 86_400_000;

// Chart colours (>= 3:1 on white): rise orange-red, fall green, flat grey.
const RISE = "#D9572B";
const FALL = "#2F7D4F";
const FLAT = "#948676";

/** Daily / weekly, from how often the item was actually surveyed nationwide
 *  in the 30-day window. */
function isDaily(ing: Ingredient) {
  const days = ing.survey_days ?? ing.history.length;
  return days >= DAILY_MIN_SURVEY_DAYS;
}

/** Surveyed nationwide about once a month (e.g. fresh milk): 90-day window,
 *  and changes compare with the previous survey day instead of a week back. */
const isMonthly = (ing: Ingredient) => ing.cadence === "monthly";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "23 Nov 2026" for a YYYY-MM-DD survey day, read as a calendar date. */
const fmtDayYear = (isoDay: string) =>
  new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** The series a card draws: national history, or the selected state's own
 *  medians on the days that state was surveyed (gaps are skipped, never filled). */
function seriesFor(ing: Ingredient, state: string): HistoryPoint[] {
  if (state === "Malaysia") return ing.history;
  const values = ing.by_state_history?.[state];
  if (!values) return [];
  return ing.history.flatMap((h, i) => (values[i] == null ? [] : [{ date: h.date, price: values[i] as number }]));
}

const pctChange = (from: number, to: number) => (from ? ((to - from) / from) * 100 : null);

/** Same rule as the price script's weekly change: latest point vs the last
 *  survey day at least 7 days earlier. Null if the series doesn't reach back. */
function weekChange(series: HistoryPoint[]): number | null {
  const last = series.at(-1);
  if (!last) return null;
  const cutoff = Date.parse(`${last.date}T00:00:00Z`) - WEEK_DAYS * DAY;
  const ref = [...series].reverse().find((p) => Date.parse(`${p.date}T00:00:00Z`) <= cutoff);
  return ref ? pctChange(ref.price, last.price) : null;
}

/** Latest point vs the survey day before it (monthly items). */
function previousSurveyChange(series: HistoryPoint[]): { pct: number | null; ref: HistoryPoint | null } {
  const last = series.at(-1);
  const ref = series.length > 1 ? series[series.length - 2] : null;
  return { pct: last && ref ? pctChange(ref.price, last.price) : null, ref };
}

const trendColor = (pct: number | null) => {
  const r = pct === null ? 0 : Math.round(pct * 10);
  return r > 0 ? RISE : r < 0 ? FALL : FLAT;
};

/** Small coloured chip: ▲ 2.4% this week. */
function ChangeChip({ pct, label, title }: { pct: number | null; label: string; title?: string }) {
  const r = pct === null ? null : Math.round(pct * 10) / 10;
  const tone =
    r === null || r === 0 ? "bg-line text-muted" : r > 0 ? "bg-loss-soft text-loss" : "bg-gain-soft text-gain-strong";
  return (
    <span title={title} className={`chip inline-flex items-center gap-1 px-2 py-0.5 text-xs ${tone}`}>
      {r === null ? (
        "—"
      ) : r === 0 ? (
        "no change"
      ) : (
        <>
          <span aria-hidden="true" className="text-[0.65rem]">
            {r > 0 ? "▲" : "▼"}
          </span>
          <span className="sr-only">{r > 0 ? "up" : "down"}</span>
          <span className="font-semibold">{Math.abs(r).toFixed(1)}%</span>
        </>
      )}
      <span className="font-normal opacity-80">{label}</span>
    </span>
  );
}

function FrequencyChip({ ing }: { ing: Ingredient }) {
  if (isMonthly(ing)) {
    return (
      <span className="chip chip-weekly" title="Surveyed nationwide about once a month">
        updated monthly
      </span>
    );
  }
  const daily = isDaily(ing);
  return (
    <span
      className={`chip ${daily ? "chip-daily" : "chip-weekly"}`}
      title={daily ? "Surveyed nationwide most days" : "Surveyed nationwide about once a week"}
    >
      {daily ? "daily" : "weekly"}
    </span>
  );
}

function PriceCard({ ing, state }: { ing: Ingredient; state: string }) {
  const stateSeries = seriesFor(ing, state);
  // A state with no rows for this item falls back to the national series.
  const usingState = state !== "Malaysia" && stateSeries.length > 0;
  const series = usingState ? stateSeries : ing.history;
  const where = usingState ? state : "national median";

  const first = series[0];
  const last = series.at(-1);
  const price = last?.price ?? ing.latest_price;
  const monthly = isMonthly(ing);
  // Weekly items: national weekly change comes from the price script; a
  // state's is worked out the same way from its own series. Monthly items:
  // vs the previous survey day that exists, labelled with its date.
  const prevSurvey = monthly ? previousSurveyChange(series) : null;
  const week = prevSurvey ? prevSurvey.pct : usingState ? weekChange(series) : ing.change_pct;
  const weekLabel = prevSurvey
    ? prevSurvey.ref
      ? `since ${fmtDay(prevSurvey.ref.date)}`
      : "no earlier survey"
    : "this week";
  // "Since" covers exactly the drawn period: first plotted point -> latest.
  const since = first && last && series.length > 1 ? pctChange(first.price, last.price) : null;
  // Monthly with only two points: both chips would say the same thing.
  const showSince = first && !(prevSurvey?.ref && prevSurvey.ref.date === first.date);
  const rising = !monthly && week !== null && week > ALERT_THRESHOLD;

  const weekTitle = prevSurvey
    ? prevSurvey.ref
      ? `vs RM ${prevSurvey.ref.price.toFixed(2)} on ${fmtDay(prevSurvey.ref.date)}, the previous survey day (${where})`
      : undefined
    : !usingState && ing.previous_date
      ? `vs RM ${ing.previous_price.toFixed(2)} on ${fmtDay(ing.previous_date)} (national median)`
      : undefined;
  const sinceTitle = first ? `vs RM ${first.price.toFixed(2)} on ${fmtDay(first.date)}` : undefined;

  return (
    <article
      className={`card flex flex-col p-5 ${rising ? "border-t-[3px] border-t-rise" : ""}`}
      aria-labelledby={`card-${ing.group ?? ing.name}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`card-${ing.group ?? ing.name}`} className="font-semibold leading-snug">
            {ing.name}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {ing.unit} <FrequencyChip ing={ing} />
          </p>
        </div>
      </div>

      <p className="mt-3 text-3xl font-semibold tracking-tight">
        RM {price.toFixed(2)}
        <span className="ml-1.5 align-middle text-xs font-normal text-muted">
          {usingState ? state : state === "Malaysia" ? "national" : `national (no ${state} data)`}
        </span>
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <ChangeChip pct={week} label={weekLabel} title={weekTitle} />
        {first && showSince && <ChangeChip pct={since} label={`since ${fmtDay(first.date)}`} title={sinceTitle} />}
      </div>

      <div className="mt-4">
        <CardChart
          points={series}
          color={trendColor(since)}
          where={where}
          label={
            first && last
              ? `${ing.name}, ${where}: ${series.length} survey days, RM ${first.price.toFixed(2)} on ${fmtDay(first.date)} to RM ${last.price.toFixed(2)} on ${fmtDay(last.date)}.`
              : `${ing.name}: no survey data.`
          }
        />
        {first && last && (
          <div className="mt-1 flex justify-between text-[0.6875rem] text-muted" aria-hidden="true">
            <span>{fmtDay(first.date)}</span>
            <span>{fmtDay(last.date)}</span>
          </div>
        )}
      </div>

      <p className="mt-3 border-t border-line pt-2.5 text-xs text-muted">
        {monthly ? (
          <>
            As of <span className="font-medium text-ink">{last ? fmtDayYear(last.date) : "—"}</span> · Updated
            monthly
          </>
        ) : (
          <>Surveyed {last ? fmtDay(last.date) : "—"}</>
        )}
      </p>
    </article>
  );
}

export default function MarketPricesClient({ data }: { data: MarketPricesData }) {
  const states = Array.from(new Set(data.ingredients.flatMap((ing) => Object.keys(ing.by_state)))).sort();

  const [selectedState, setSelectedState] = useState<string>("Malaysia");

  // "This week" alert: monthly items have no weekly change.
  const alertIngredients = data.ingredients.filter((ing) => !isMonthly(ing) && ing.change_pct > ALERT_THRESHOLD);
  const monthlyNames = data.ingredients.filter(isMonthly).map((ing) => ing.name);
  // "A", "A and B", "A, B and C"
  const monthlyList =
    monthlyNames.length > 1 ? `${monthlyNames.slice(0, -1).join(", ")} and ${monthlyNames.at(-1)}` : monthlyNames[0];
  const isSampleData = data.source.includes("SAMPLE");
  const sellingPrices = data.selling_prices ?? [];
  // Survey dates come from the cards themselves (each item's as_of), never
  // from today's date: the newest one, and the one most cards share.
  const surveyDays = data.ingredients.map((i) => i.as_of ?? i.history.at(-1)?.date).filter((d): d is string => !!d);
  const newest = [...surveyDays].sort().at(-1) ?? null;
  const dayCounts = new Map<string, number>();
  for (const d of surveyDays) dayCounts.set(d, (dayCounts.get(d) ?? 0) + 1);
  const commonest = [...dayCounts.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
  const newestCount = newest ? (dayCounts.get(newest) ?? 0) : 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Market Prices</h1>
          <p className="mt-2 text-muted">
            Shop prices for common bakery and café ingredients in Malaysia.
            {newest &&
              (commonest && commonest !== newest ? (
                <>
                  {" "}
                  Latest survey {fmtDay(newest)} ({newestCount} item{newestCount === 1 ? "" : "s"}); most prices are
                  from {fmtDay(commonest)}. Each card shows its own date.
                </>
              ) : (
                <> Latest survey {fmtDay(newest)}.</>
              ))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="state-filter" className="text-sm font-medium text-muted">
            State
          </label>
          <select
            id="state-filter"
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="field"
          >
            <option value="Malaysia">Malaysia (national)</option>
            {states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isSampleData && (
        <p className="mb-6 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm">
          <strong className="font-semibold">Sample data.</strong> Run{" "}
          <code className="rounded bg-surface px-1 text-xs">python scripts/update_prices.py</code> to load real
          PriceCatcher prices.
        </p>
      )}

      {alertIngredients.length > 0 ? (
        <section
          aria-labelledby="alerts-heading"
          className="mb-6 rounded-lg border border-loss/25 border-l-4 border-l-loss bg-loss-soft px-4 py-3"
        >
          <h2 id="alerts-heading" className="font-semibold text-loss">
            Price went up more than {ALERT_THRESHOLD}% this week
          </h2>
          <ul className="mt-1.5 flex flex-col gap-0.5 text-sm">
            {alertIngredients.map((ing) => (
              <li key={ing.name}>
                <span className="font-medium">{ing.name}</span>{" "}
                <span className="font-semibold text-loss">▲ {ing.change_pct.toFixed(1)}%</span>{" "}
                <span className="text-muted">
                  to RM {ing.latest_price.toFixed(2)} per {ing.unit}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mb-6 text-sm text-muted">No ingredient rose more than {ALERT_THRESHOLD}% this week.</p>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {data.ingredients.map((ing) => (
          <PriceCard key={ing.name} ing={ing} state={selectedState} />
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Median price at supermarkets, mini markets, sundry shops, wet markets and wholesalers. Charts join the days
        that were actually surveyed; “since” compares the latest price with the first day drawn. Hover or tap a chart
        to read a day.
        {monthlyNames.length > 0 && (
          <>
            {" "}
            {monthlyList} {monthlyNames.length === 1 ? "is" : "are"} surveyed nationwide about once a month, so{" "}
            {monthlyNames.length === 1 ? "its card covers 90 days and compares" : "their cards cover 90 days and compare"}{" "}
            with the previous survey day.
          </>
        )}
      </p>

      {sellingPrices.length > 0 && (
        <section className="mt-10" aria-labelledby="selling-heading">
          <h2 id="selling-heading" className="section-title">
            Selling prices at restaurants
          </h2>
          <p className="mt-1 text-sm text-muted">
            Median price of ready drinks and food at restaurants, food courts and Medan Selera.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {sellingPrices.map((r) => (
              <PriceCard key={r.name} ing={r} state={selectedState} />
            ))}
          </div>
        </section>
      )}

      <footer className="mt-10 flex flex-col gap-1 border-t border-line pt-4 text-xs text-muted">
        <p>
          Last updated: <span className="text-ink">{formatDate(data.updated_at)}</span>
        </p>
        <p>
          Source: <span className="text-ink">{data.source}</span>
        </p>
      </footer>
    </div>
  );
}
