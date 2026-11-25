/** Date helpers shared by server and client code (no "use client"). */

const DAY = 86_400_000;

/** First day of a window of `days` days ending on `endIsoDay` (YYYY-MM-DD). */
export function windowStartFor(endIsoDay: string, days: number): string {
  return new Date(Date.parse(`${endIsoDay}T00:00:00Z`) - (days - 1) * DAY).toISOString().slice(0, 10);
}
