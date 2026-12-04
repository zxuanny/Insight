/** The numbers a price card shows, worked out from its series. Shared by the
 *  cards and by sorting, so the order always matches what is on screen. */
import type { HistoryPoint, Ingredient } from "@/lib/market-data";

const DAILY_MIN_SURVEY_DAYS = 20; // of the last 30 days
const WEEK_DAYS = 7;
const DAY = 86_400_000;

export type Frequency = "daily" | "weekly" | "monthly";

/** Surveyed nationwide about once a month (e.g. tea, Milo): 90-day window,
 *  and changes compare with the previous survey day instead of a week back. */
export const isMonthly = (ing: Ingredient) => ing.cadence === "monthly";

/** Daily / weekly, from how often the item was actually surveyed nationwide
 *  in the 30-day window. */
export function frequencyOf(ing: Ingredient): Frequency {
  if (isMonthly(ing)) return "monthly";
  return (ing.survey_days ?? ing.history.length) >= DAILY_MIN_SURVEY_DAYS ? "daily" : "weekly";
}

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

export function cardNumbers(ing: Ingredient, state: string) {
  const stateSeries = seriesFor(ing, state);
  // A state with no rows for this item falls back to the national series.
  const usingState = state !== "Malaysia" && stateSeries.length > 0;
  const series = usingState ? stateSeries : ing.history;
  const first = series[0];
  const last = series.at(-1);
  // Weekly items: national weekly change comes from the price script; a
  // state's is worked out the same way from its own series. Monthly items:
  // vs the previous survey day that exists, labelled with its date.
  const prevSurvey = isMonthly(ing) ? previousSurveyChange(series) : null;
  const week = prevSurvey ? prevSurvey.pct : usingState ? weekChange(series) : ing.change_pct;
  // "Since" covers exactly the drawn period: first plotted point -> latest.
  const since = first && last && series.length > 1 ? pctChange(first.price, last.price) : null;
  return { usingState, series, first, last, price: last?.price ?? ing.latest_price, prevSurvey, week, since };
}
