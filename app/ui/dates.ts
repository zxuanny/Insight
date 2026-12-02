/** Date helpers shared by server and client code (no "use client"). */

const DAY = 86_400_000;

/** First day of a window of `days` days ending on `endIsoDay` (YYYY-MM-DD). */
export function windowStartFor(endIsoDay: string, days: number): string {
  return new Date(Date.parse(`${endIsoDay}T00:00:00Z`) - (days - 1) * DAY).toISOString().slice(0, 10);
}

/** Locale used to format dates for each app language. */
export const dateLocale = (lang: "en" | "ms") => (lang === "ms" ? "ms-MY" : "en-MY");

/** "23 Nov" (or "23 Nov 2026") for a YYYY-MM-DD survey day, read as a calendar date. */
export function dayLabel(isoDay: string, lang: "en" | "ms", withYear = false): string {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString(dateLocale(lang), {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  });
}
