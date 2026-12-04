"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Ingredient, MarketPricesData } from "./page";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { dayLabel } from "../ui/dates";
import type { MarketRef } from "@/lib/costing/types";
import CardChart from "./CardChart";
import PriceComparison from "./PriceComparison";
import MarketToolbar from "./MarketToolbar";
import { parseView, selectIngredients, viewQuery, type View } from "./filtering";
import { cardNumbers, frequencyOf, isMonthly } from "./series";

const ALERT_THRESHOLD = 5; // percent

// Chart colours (>= 3:1 on white): rise orange-red, fall green, flat grey.
const RISE = "#D9572B";
const FALL = "#2F7D4F";
const FLAT = "#948676";

const trendColor = (pct: number | null) => {
  const r = pct === null ? 0 : Math.round(pct * 10);
  return r > 0 ? RISE : r < 0 ? FALL : FLAT;
};

/** Small coloured chip: ▲ 2.4% this week. */
function ChangeChip({ pct, label, title }: { pct: number | null; label: string; title?: string }) {
  const { t } = useI18n();
  const r = pct === null ? null : Math.round(pct * 10) / 10;
  const tone =
    r === null || r === 0 ? "bg-line text-muted" : r > 0 ? "bg-loss-soft text-loss" : "bg-gain-soft text-gain-strong";
  return (
    <span title={title} className={`chip inline-flex items-center gap-1 px-2 py-0.5 text-xs ${tone}`}>
      {r === null ? (
        "—"
      ) : r === 0 ? (
        t("common.noChange")
      ) : (
        <>
          <span aria-hidden="true" className="text-[0.65rem]">
            {r > 0 ? "▲" : "▼"}
          </span>
          <span className="sr-only">{r > 0 ? t("common.up") : t("common.down")}</span>
          <span className="font-semibold">{Math.abs(r).toFixed(1)}%</span>
        </>
      )}
      <span className="font-normal opacity-80">{label}</span>
    </span>
  );
}

function FrequencyChip({ ing }: { ing: Ingredient }) {
  const { t } = useI18n();
  if (isMonthly(ing)) {
    return (
      <span className="chip chip-weekly" title={t("mp.monthlyTitle")}>
        {t("mp.monthlyChip")}
      </span>
    );
  }
  const daily = frequencyOf(ing) === "daily";
  return (
    <span
      className={`chip ${daily ? "chip-daily" : "chip-weekly"}`}
      title={daily ? t("mp.dailyTitle") : t("mp.weeklyTitle")}
    >
      {daily ? t("mp.daily") : t("mp.weekly")}
    </span>
  );
}

function PriceCard({ ing, state }: { ing: Ingredient; state: string }) {
  const { t, lang } = useI18n();
  const fmtDay = (d: string) => dayLabel(d, lang);
  const { usingState, series, first, last, price, prevSurvey, week, since } = cardNumbers(ing, state);
  const where = usingState ? state : t("mp.whereNational");
  const monthly = isMonthly(ing);
  const weekLabel = prevSurvey
    ? prevSurvey.ref
      ? t("mp.sinceDay", { day: fmtDay(prevSurvey.ref.date) })
      : t("mp.noEarlier")
    : t("mp.thisWeek");
  // Monthly with only two points: both chips would say the same thing.
  const showSince = first && !(prevSurvey?.ref && prevSurvey.ref.date === first.date);
  const rising = !monthly && week !== null && week > ALERT_THRESHOLD;

  const weekTitle = prevSurvey
    ? prevSurvey.ref
      ? t("mp.titlePrev", { price: prevSurvey.ref.price.toFixed(2), day: fmtDay(prevSurvey.ref.date), where })
      : undefined
    : !usingState && ing.previous_date
      ? t("mp.titleNat", { price: ing.previous_price.toFixed(2), day: fmtDay(ing.previous_date) })
      : undefined;
  const sinceTitle = first ? t("mp.titleSince", { price: first.price.toFixed(2), day: fmtDay(first.date) }) : undefined;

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
          {usingState ? state : state === "Malaysia" ? t("mp.national") : t("mp.nationalNo", { state })}
        </span>
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <ChangeChip pct={week} label={weekLabel} title={weekTitle} />
        {first && showSince && <ChangeChip pct={since} label={t("mp.sinceDay", { day: fmtDay(first.date) })} title={sinceTitle} />}
      </div>

      <div className="mt-4">
        <CardChart
          points={series}
          color={trendColor(since)}
          where={where}
          label={
            first && last
              ? t("mp.aria", {
                  name: ing.name,
                  where,
                  n: series.length,
                  from: first.price.toFixed(2),
                  fromDay: fmtDay(first.date),
                  to: last.price.toFixed(2),
                  toDay: fmtDay(last.date),
                })
              : t("mp.ariaNone", { name: ing.name })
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
          t("mp.asOf", { date: last ? dayLabel(last.date, lang, true) : "—" })
        ) : (
          t("mp.surveyed", { day: last ? fmtDay(last.date) : "—" })
        )}
      </p>
    </article>
  );
}

const statesOf = (data: MarketPricesData) => Array.from(new Set(data.ingredients.flatMap((ing) => Object.keys(ing.by_state)))).sort();

/** The search, sort, filter and state live in the URL, so a link or a refresh
 *  keeps them. The server renders the plain page; the URL is read in the browser. */
export default function MarketPricesClient({ data, markets }: { data: MarketPricesData; markets: MarketRef[] }) {
  return (
    <Suspense fallback={<MarketPrices data={data} markets={markets} query="" />}>
      <FromUrl data={data} markets={markets} />
    </Suspense>
  );
}

function FromUrl({ data, markets }: { data: MarketPricesData; markets: MarketRef[] }) {
  return <MarketPrices data={data} markets={markets} query={useSearchParams().toString()} />;
}

function MarketPrices({ data, markets, query }: { data: MarketPricesData; markets: MarketRef[]; query: string }) {
  const { t, lang, rich } = useI18n();
  const fmtDay = (d: string) => dayLabel(d, lang);
  const states = statesOf(data);

  // The controls are held here so typing stays instant, and written to the
  // URL on every change. A URL changed from outside (a link) is taken over.
  const read = (q: string) => parseView(new URLSearchParams(q), states);
  const [view, setView] = useState<View>(() => read(query));
  const [seenQuery, setSeenQuery] = useState(query);
  if (query !== seenQuery) {
    setSeenQuery(query);
    const next = read(query);
    if (viewQuery(next) !== viewQuery(view)) setView(next);
  }
  function change(patch: Partial<View>) {
    const next = { ...view, ...patch };
    setView(next);
    const qs = viewQuery(next);
    // Replaces the entry: typing must not fill the Back button's history.
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }
  const selectedState = view.state;
  const shown = selectIngredients(data.ingredients, view);

  // "This week" alert: monthly items have no weekly change.
  const alertIngredients = data.ingredients.filter((ing) => !isMonthly(ing) && ing.change_pct > ALERT_THRESHOLD);
  const monthlyNames = data.ingredients.filter(isMonthly).map((ing) => ing.name);
  // "A", "A and B", "A, B and C"
  const monthlyList =
    monthlyNames.length > 1 ? `${monthlyNames.slice(0, -1).join(", ")}${t("mp.and")}${monthlyNames.at(-1)}` : monthlyNames[0];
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
          <h1 className="page-title">{t("mp.title")}</h1>
          <p className="mt-2 text-muted">
            {t("mp.intro")}
            {newest &&
              (commonest && commonest !== newest
                ? ` ${t(newestCount === 1 ? "mp.latestMany.one" : "mp.latestMany.other", { date: fmtDay(newest), n: newestCount, common: fmtDay(commonest) })}`
                : ` ${t("mp.latest", { date: fmtDay(newest) })}`)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="state-filter" className="text-sm font-medium text-muted">
            {t("mp.state")}
          </label>
          <select
            id="state-filter"
            value={selectedState}
            onChange={(e) => change({ state: e.target.value })}
            className="field"
          >
            <option value="Malaysia">{t("mp.nationalOpt")}</option>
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
          <strong className="font-semibold">{t("mp.sampleBold")}</strong>{" "}
          {rich("mp.sampleRun", {
            cmd: <code className="rounded bg-surface px-1 text-xs">python scripts/update_prices.py</code>,
          })}
        </p>
      )}

      {/* SME: own prices vs KPDN. Franchise: HQ prices vs KPDN (saved business type). */}
      <PriceComparison markets={markets} source={data.source} />

      {alertIngredients.length > 0 ? (
        <section
          aria-labelledby="alerts-heading"
          className="mb-6 rounded-lg border border-loss/25 border-l-4 border-l-loss bg-loss-soft px-4 py-3"
        >
          <h2 id="alerts-heading" className="font-semibold text-loss">
            {t("mp.alertTitle", { n: ALERT_THRESHOLD })}
          </h2>
          <ul className="mt-1.5 flex flex-col gap-0.5 text-sm">
            {alertIngredients.map((ing) => (
              <li key={ing.name}>
                <span className="font-medium">{ing.name}</span>{" "}
                <span className="font-semibold text-loss">▲ {ing.change_pct.toFixed(1)}%</span>{" "}
                <span className="text-muted">
                  {t("mp.alertLine", { price: ing.latest_price.toFixed(2), unit: ing.unit })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mb-6 text-sm text-muted">{t("mp.noRise", { n: ALERT_THRESHOLD })}</p>
      )}

      <MarketToolbar view={view} shown={shown.length} total={data.ingredients.length} onChange={change} />

      {shown.length === 0 ? (
        <div className="card p-7 text-center">
          <p className="font-semibold">{view.q ? t("mp.noMatch", { q: view.q }) : t("mp.noneInFilter")}</p>
          <p className="mt-1.5 text-sm text-muted">{view.q ? t("mp.noMatchHint") : t("mp.noneInFilterHint")}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {view.q && (
              <button type="button" className="btn btn-primary !min-h-11" onClick={() => change({ q: "" })}>
                {t("mp.searchClearLong")}
              </button>
            )}
            {view.updated !== "all" && (
              <button type="button" className="btn !min-h-11" onClick={() => change({ updated: "all" })}>
                {t("mp.showEvery")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((ing) => (
            <PriceCard key={ing.name} ing={ing} state={selectedState} />
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        {t("mp.footnote")}
        {monthlyNames.length > 0 && (
          <> {t(monthlyNames.length === 1 ? "mp.monthlyOne" : "mp.monthlyMany", { names: monthlyList })}</>
        )}
      </p>

      {sellingPrices.length > 0 && (
        <section className="mt-10" aria-labelledby="selling-heading">
          <h2 id="selling-heading" className="section-title">
            {t("mp.sellingHeading")}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {t("mp.sellingNote")}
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
          {t("mp.updated", { date: "" })}<span className="text-ink">{dayLabel(data.updated_at.slice(0, 10), lang, true)}</span>
        </p>
        <p>
          {t("mp.source", { source: "" })}<span className="text-ink">{data.source}</span>
        </p>
      </footer>
    </div>
  );
}
