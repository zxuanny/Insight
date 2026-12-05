"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  WEEKS_PER_MONTH,
  compareWithMarket,
  costAll,
  effectiveIngredient,
  isFranchise,
  isOutlier,
  marginSummary,
  marginTarget,
  monthlyGross,
  PRICE_RISE_PCT,
  RISK_SHOCK_PCT,
  pricingOptionsFor,
  priorityOf,
  riskyProducts,
  type ProductCosting,
  type RiskReason,
} from "@/lib/costing/calc";
import { hoursText, roundingStep, warnPoints } from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import type { MarketRef } from "@/lib/costing/types";
import { downloadCsv, toCsv, type Cell } from "@/lib/csv";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { pct, round2, rmFull as money, unitPriceLabel } from "../products/format";
import { dateLocale } from "../ui/dates";
import Kpi from "../ui/Kpi";
import Logo, { Wordmark } from "../ui/Logo";
import MarginPill from "../ui/MarginPill";
import PriorityPill from "../ui/PriorityPill";
import RiskyPill from "../ui/RiskyPill";
import { riskText } from "../ui/riskText";

export type MarketRow = {
  kind: "ingredient" | "selling";
  /** PriceCatcher ingredient group; null for selling prices. */
  group: string | null;
  name: string;
  unit: string;
  price: number;
  asOf: string | null;
  changePct: number | null;
  change30Pct: number | null;
  monthly: boolean;
};

/** Which products the report, its printout and the CSV files cover. */
const SHOWS = ["all", "below", "risky"] as const;
type Show = (typeof SHOWS)[number];
const parseShow = (v: string | null): Show => SHOWS.find((s) => s === v) ?? "all";

function setShow(show: Show) {
  const q = new URLSearchParams(window.location.search);
  q.set("show", show);
  window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
}

const today = () => new Date().toISOString().slice(0, 10);
const r2 = (n: number) => round2(n);
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

type Props = { markets: MarketRef[]; marketSource: string; marketRows: MarketRow[] };

function FromUrl(props: Props) {
  return <Reports {...props} show={parseShow(useSearchParams().get("show"))} />;
}

export default function ReportsClient(props: Props) {
  return (
    <Suspense fallback={<Reports {...props} show="all" />}>
      <FromUrl {...props} />
    </Suspense>
  );
}

function Reports({ markets, marketSource, marketRows, show }: Props & { show: Show }) {
  const { t, lang } = useI18n();
  const { state } = useCostingState();

  if (!state) return <p className="text-sm text-muted">{t("common.loading")}</p>;

  const target = marginTarget(state);
  const step = roundingStep(state);
  const warn = warnPoints(state);
  const allCostings = costAll(state);
  const all = marginSummary(allCostings);
  const franchise = isFranchise(state);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const shop = state.shopName?.trim();
  const weeklyOf = new Map(state.products.map((p) => [p.id, p.weeklySales]));
  const catOf = new Map(state.products.map((p) => [p.id, p.category ?? "other"]));

  const belowTarget = allCostings.filter((c) => c.lowMargin && !isOutlier(c)).sort((a, b) => (a.marginPct as number) - (b.marginPct as number));
  const risky = riskyProducts(state, allCostings, markets, warn);
  const reasonsOf = new Map(risky.map((x) => [x.costing.productId, x.reasons]));
  /** On target / Risky / Below target, or why there is no margin to judge. */
  const statusKey = (c: ProductCosting): MessageKey =>
    !c.hasRecipe ? "pc.noRecipe" : !c.complete ? "pc.checkRecipe" : isOutlier(c) ? "hd.checkAmounts" : c.lowMargin ? "rep.sBelow" : reasonsOf.has(c.productId) ? "risk.pill" : "rep.sOk";
  const groups: Record<Show, ProductCosting[]> = { all: allCostings, below: belowTarget, risky: risky.map((x) => x.costing) };
  // Everything below is worked out for the chosen group only.
  const filtered = show !== "all";
  const costings = groups[show];
  const emptyGroup = filtered && costings.length === 0;
  const { average, counted, notCounted, lowest } = marginSummary(costings);
  const sortedByMargin = [...counted].sort((a, b) => (b.marginPct as number) - (a.marginPct as number));
  const sorted = [...costings].sort((a, b) => (a.marginPct ?? -Infinity) - (b.marginPct ?? -Infinity));
  const dateText = new Date().toLocaleDateString(dateLocale(lang), { day: "numeric", month: "long", year: "numeric" });
  const hours = hoursText(state.bizHours, DAY_KEYS.map((k) => t(`d.${k}` as "d.mon")), t("set.everyDay")) ?? state.openingHours ?? null;
  const bizLine = [shop, t(franchise ? "biz.franchise" : "biz.sme"), state.address, state.phone, hours].filter(Boolean).join(" · ");

  // Estimated monthly figures: only from the owner's own sold-per-week numbers.
  const rows = costings.map((c) => {
    const weekly = weeklyOf.get(c.productId);
    const units = weekly !== undefined && c.hasRecipe && c.complete ? weekly * WEEKS_PER_MONTH : null;
    return { c, units, rev: units === null ? null : units * c.sellingPrice, gp: units === null ? null : units * c.grossProfit };
  });
  const est = rows.filter((r) => r.units !== null);
  const hasEstimates = est.length > 0;
  const totRev = est.reduce((s, r) => s + (r.rev as number), 0);
  const totGp = est.reduce((s, r) => s + (r.gp as number), 0);
  const ranked = filtered ? rows : hasEstimates ? [...rows].sort((a, b) => (b.gp ?? -Infinity) - (a.gp ?? -Infinity)) : [...rows].sort((a, b) => (b.c.marginPct ?? -Infinity) - (a.c.marginPct ?? -Infinity));
  // Ingredient cost per month, from the products that have an estimate.
  const ingCost = new Map<string, number>();
  for (const r of est) {
    for (const l of r.c.lines) {
      if (l.cost === null) continue;
      ingCost.set(l.ingredientName, (ingCost.get(l.ingredientName) ?? 0) + ((r.units as number) * l.cost) / r.c.batchYield);
    }
  }
  const ingRows = [...ingCost.entries()].sort((a, b) => b[1] - a[1]);
  const ingTotal = ingRows.reduce((s, [, v]) => s + v, 0);

  // Recommendations: every product below target, with the option the AI Profit
  // Advisor calls most realistic (calc.ts pricingOptions).
  const recs = sorted
    .filter((c) => priorityOf(c, target, warn) === "high" || priorityOf(c, target, warn) === "medium")
    .map((c) => ({ c, ...realisticOption(c) }));

  function realisticOption(c: ProductCosting): { action: string | null; large: boolean } {
    const o = pricingOptionsFor(c, target, step);
    const raise = (price: number, increase: number) => ({ price: money(price), pct: increase.toFixed(1) });
    if (o?.recommended === "cost" && o.cost) {
      return { action: t("rep.recCut", { ingredient: o.cost.ingredient, p: o.cost.cutPct }), large: false };
    }
    if (o?.recommended === "combined" && o.combined) {
      const k = o.combined;
      const cut = { ingredient: k.ingredient, p: k.cutPct };
      // With a RM 0.50 step, a low price may have no room for a rise of 10% or less.
      return { action: k.increasePct > 0 ? t("rep.recBoth", { ...raise(k.newPrice, k.increasePct), ...cut }) : t("rep.recCut", cut), large: false };
    }
    if (o?.price) return { action: t("rep.recRaise", raise(o.price.newPrice, o.price.increasePct)), large: o.price.large };
    return { action: null, large: false };
  }

  const reasonText = (reasons: RiskReason[]) => reasons.map((x) => riskText(x, t)).join("; ");
  const fileName = (what: string) => `lakulaba-${what}${filtered ? `-${show}` : ""}-${today()}.csv`;
  // Ingredients used by the chosen group, and their market groups.
  const groupProducts = state.products.filter((p) => costings.some((c) => c.productId === p.id));
  const usedIds = new Set(groupProducts.flatMap((p) => p.recipe.map((l) => l.ingredientId)));
  const shownIngredients = filtered ? state.ingredients.filter((i) => usedIds.has(i.id)) : state.ingredients;
  const usedGroups = new Set(shownIngredients.map((i) => i.marketGroup).filter(Boolean));
  const shownMarket = filtered ? marketRows.filter((m) => m.group !== null && usedGroups.has(m.group)) : marketRows;

  /** Why these ingredients are in the Risky export: the risk reasons that name
   *  them, else the risky products that use them. */
  function ingredientReason(ids: string[]): string {
    const named = risky.flatMap((x) =>
      x.reasons
        .filter((reason) => reason.kind !== "near" && ids.includes(reason.ingredientId))
        .map((reason) => `${x.costing.name}: ${riskText(reason, t)}`),
    );
    if (named.length > 0) return named.join("; ");
    const names = groupProducts.filter((p) => p.recipe.some((l) => ids.includes(l.ingredientId))).map((p) => p.name);
    return t("rep.usedIn", { names: names.join(", ") });
  }

  function exportProducts() {
    const rowsCsv: Cell[][] = [
      [t("csv.product"), t("csv.price"), t("csv.cost"), t("csv.profit"), t("csv.margin"), t("csv.status"), t("csv.batch"), t("csv.weekly"), t("csv.monthlyGp"), ...(show === "risky" ? [t("csv.reason")] : [])],
      ...sorted.map((c) => {
        const weekly = weeklyOf.get(c.productId);
        return [
          c.name,
          r2(c.sellingPrice),
          c.hasRecipe ? r2(c.costPerItem) : null,
          c.hasRecipe ? r2(c.grossProfit) : null,
          r1(c.marginPct),
          t(statusKey(c)),
          c.batchYield,
          weekly ?? null,
          weekly !== undefined && c.hasRecipe && c.complete ? r2(monthlyGross(c.grossProfit, weekly)) : null,
          ...(show === "risky" ? [reasonText(reasonsOf.get(c.productId) ?? [])] : []),
        ];
      }),
    ];
    downloadCsv(fileName("products"), toCsv(rowsCsv));
  }

  function exportIngredients() {
    const header: Cell[] = [
      t("csv.ingredient"), t("csv.type"), t("csv.packPrice"), t("csv.packSize"), t("csv.unit"), t("csv.unitCost"),
      ...(franchise ? [t("csv.hq")] : []),
      t("csv.marketItem"), t("csv.marketPrice"), t("csv.marketPack"), t("csv.marketDate"), t("csv.vsMarket"),
      ...(show === "risky" ? [t("csv.reason")] : []),
    ];
    const body = [...shownIngredients]
      .sort((a, b) => Number(!!a.isPackaging) - Number(!!b.isPackaging) || a.name.localeCompare(b.name))
      .map((i): Cell[] => {
        const eff = effectiveIngredient(i, franchise);
        const m = i.marketGroup ? marketByGroup.get(i.marketGroup) : undefined;
        const diff = m ? compareWithMarket(eff, m) : null;
        return [
          i.name,
          t(i.isPackaging ? "csv.typePack" : "csv.typeIng"),
          r2(eff.purchasePrice),
          i.packSize,
          i.packUnit,
          unitPriceLabel(eff),
          ...(franchise ? [i.hqSupplyPrice !== undefined ? r2(i.hqSupplyPrice) : null] : []),
          m?.name ?? null,
          m ? r2(m.price) : null,
          m?.unitLabel ?? null,
          m?.asOf ?? null,
          r1(diff),
          ...(show === "risky" ? [ingredientReason([i.id])] : []),
        ];
      });
    downloadCsv(fileName("ingredient-costs"), toCsv([header, ...body]));
  }

  function exportMarket() {
    const body: Cell[][] = [
      [t("csv.category"), t("csv.mItem"), t("csv.unit"), t("csv.mLatest"), t("csv.mDate"), t("csv.mWeek"), t("csv.m30"), t("csv.mFreq"), t("csv.source"), ...(show === "risky" ? [t("csv.reason")] : [])],
      ...shownMarket.map((m): Cell[] => [
        t(m.kind === "ingredient" ? "csv.catIngredient" : "csv.catSelling"),
        m.name,
        m.unit,
        r2(m.price),
        m.asOf,
        r1(m.changePct),
        r1(m.change30Pct),
        t(m.monthly ? "csv.freqMonthly" : "csv.freqWeekly"),
        marketSource,
        ...(show === "risky" ? [ingredientReason(shownIngredients.filter((i) => i.marketGroup === m.group).map((i) => i.id))] : []),
      ]),
    ];
    downloadCsv(fileName("market-prices"), toCsv(body));
  }

  const reasonList = (c: ProductCosting) => (
    <ul className="mt-1 text-[13px] font-normal print:min-w-[230px]" aria-label={t("csv.reason")}>
      {(reasonsOf.get(c.productId) ?? []).map((reason) => (
        <li key={riskText(reason, t)}>• {riskText(reason, t)}</li>
      ))}
    </ul>
  );

  /** Price / cost / profit / margin table used for the highest, lowest, below-target and risky lists. */
  const miniTable = (list: ProductCosting[], withReasons = false) => (
    <div className="overflow-x-auto max-[760px]:overflow-visible">
      <table className="ledger rt">
        <thead>
          <tr>
            <th scope="col">{t("pc.colProduct")}</th>
            <th scope="col" className="num">{t("adv.rowPrice")}</th>
            <th scope="col" className="num">{t("adv.rowCost")}</th>
            <th scope="col" className="num">{t("adv.rowProfit")}</th>
            <th scope="col" className="num">{t("pc.colMargin")}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.productId}>
              <td data-label="" className="first font-medium">
                <div>
                  {c.name}
                  <span className="block text-[12.5px] font-normal text-muted">{t(`cat.${catOf.get(c.productId)}` as "cat.rice")}</span>
                  {withReasons && reasonList(c)}
                </div>
              </td>
              <td data-label={t("adv.rowPrice")} className="num">{money(c.sellingPrice)}</td>
              <td data-label={t("adv.rowCost")} className="num">{c.hasRecipe ? money(c.costPerItem) : "—"}</td>
              <td data-label={t("adv.rowProfit")} className={`num ${c.hasRecipe && c.grossProfit < 0 ? "text-loss" : ""}`}>{c.hasRecipe ? money(c.grossProfit) : "—"}</td>
              <td data-label={t("pc.colMargin")} className="num"><MarginPill value={c.marginPct} target={target} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="print:hidden">
        <h1 className="page-title">{t("rep.title")}</h1>
        <p className="mt-1.5 text-[15.5px] text-muted">{t("rep.sub")}</p>
        <div className="mt-3.5 flex flex-wrap items-center gap-2" role="group" aria-label={t("rep.showLabel")}>
          {SHOWS.map((s) => (
            <button key={s} type="button" className="tab !min-h-11" aria-pressed={show === s} onClick={() => setShow(s)}>
              {t(`rep.show.${s}`)} ({groups[s].length})
            </button>
          ))}
        </div>
        {show === "risky" && <p className="mt-2 max-w-3xl text-[13.5px] text-muted">{t("rep.riskyHelp", { target, warn, rise: PRICE_RISE_PCT, shock: RISK_SHOCK_PCT })}</p>}
        <div className="mt-3.5 flex flex-wrap gap-3 max-[760px]:[&>*]:flex-1">
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            {t("rep.print")}
          </button>
          <button type="button" className="btn" onClick={exportProducts} disabled={costings.length === 0}>
            {t("rep.csvProducts")}
          </button>
          <button type="button" className="btn" onClick={exportIngredients} disabled={shownIngredients.length === 0}>
            {t("rep.csvIngredients")}
          </button>
          <button type="button" className="btn" onClick={exportMarket} disabled={shownMarket.length === 0}>
            {t("rep.csvMarket")}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">{t("rep.printNote")} {t("rep.csvNote")}</p>
      </div>

      {/* The report. On screen it is a preview; printing shows only this. */}
      <article className="report flex flex-col gap-[18px]" aria-labelledby="report-title">
        <header className="card p-5 max-[760px]:p-[15px]">
          <div className="flex flex-wrap items-start justify-between gap-3.5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("rep.reportTitle")} · LakuLaba</p>
              <h2 id="report-title" className="font-display text-[22px] font-bold leading-tight">
                {t(`rep.head.${show}`)}
              </h2>
              <p className="mt-1 text-[13.5px] text-muted">{t("rep.generated", { date: dateText })}</p>
              {bizLine && <p className="mt-0.5 text-[13.5px] text-muted">{bizLine}</p>}
            </div>
            <span className="flex items-center gap-2.5" aria-hidden="true">
              <Logo size={40} />
              <Wordmark by="" showBy={false} size={21} />
            </span>
          </div>
        </header>

        {state.products.length === 0 || all.counted.length === 0 ? (
          <p className="card p-7 text-center text-muted">
            {state.products.length === 0 ? t("rep.empty") : t("ai.needProduct")}
            <span className="mt-3 block print:hidden">
              <Link href="/products" className="btn btn-primary">{t("adv.openCosting")}</Link>
            </span>
          </p>
        ) : emptyGroup ? (
          <div className="card p-7 text-center">
            <h2 className="font-display text-xl font-bold">{t(show === "below" ? "rep.emptyBelow" : "rep.emptyRisky")}</h2>
            <p className="mt-1.5 text-muted">{t(show === "below" ? "rep.emptyBelowMsg" : "rep.emptyRiskyMsg", { target })}</p>
            {show === "risky" && belowTarget.length > 0 && <p className="mt-1.5 text-sm text-muted">{t("rep.seeBelow", { n: belowTarget.length })}</p>}
            {all.notCounted > 0 && <p className="mt-1.5 text-sm text-muted">{t(all.notCounted === 1 ? "pc.notCounted.one" : "pc.notCounted.other", { n: all.notCounted })}</p>}
          </div>
        ) : (
          <>
            <section aria-labelledby="rep-overview">
              <h2 id="rep-overview" className="mb-2.5 font-display text-xl font-bold">{t("rep.overview")}</h2>
              <dl className={`grid gap-[14px] max-[900px]:grid-cols-2 max-[420px]:grid-cols-1 ${filtered ? "grid-cols-4" : "grid-cols-3"}`}>
                {hasEstimates ? (
                  <>
                    <Kpi accent="brown" label={t("dash.kRev")} value={money(totRev)} note={t("dash.estNote")} />
                    <Kpi accent="brown" label={t("dash.kCost")} value={money(totRev - totGp)} note={t("dash.estNote")} />
                    <Kpi accent="green" label={t("dash.kGp")} value={<span className="text-gain">{money(totGp)}</span>} note={t("dash.estNote")} />
                    <Kpi accent="brown" label={t("pc.kpiAvg")} value={pct(average)} note={filtered ? t("rep.ofAll", { n: costings.length, total: allCostings.length }) : t("dash.kTotalSub", { n: counted.length, i: state.ingredients.length })} />
                  </>
                ) : (
                  <>
                    <Kpi accent="brown" label={t("pc.kpiProducts")} value={String(costings.length)} note={filtered ? t("rep.ofAll", { n: costings.length, total: allCostings.length }) : notCounted > 0 ? t(notCounted === 1 ? "pc.notCounted.one" : "pc.notCounted.other", { n: notCounted }) : undefined} />
                    <Kpi accent="green" label={t("pc.kpiAvg")} value={pct(average)} />
                    <Kpi accent="brown" label={t("rep.target")} value={`${target}%`} />
                    {filtered && (
                      <Kpi accent={show === "below" ? "red" : "amber"} label={t("dash.kLow")} value={pct(lowest?.marginPct ?? null)} note={lowest?.name} tone={show === "below" ? "loss" : undefined} />
                    )}
                  </>
                )}
                {!filtered && (
                  <>
                    <Kpi accent="red" label={t("rep.belowTarget")} value={belowTarget.length} tone={belowTarget.length > 0 ? "loss" : undefined} />
                    <Kpi accent="amber" label={t("rep.riskyTitle")} value={risky.length} note={t("risk.sr")} />
                  </>
                )}
              </dl>
              {!hasEstimates && <p className="mt-2 text-xs text-muted print:hidden">{t("dash.estPrompt")}</p>}
            </section>

            <section aria-labelledby="rep-summary">
              <h2 id="rep-summary" className="mb-2.5 font-display text-xl font-bold">{t("rep.summary")}</h2>
              <div className="card p-5 max-[760px]:p-[15px]">
                <div className="overflow-x-auto max-[760px]:overflow-visible">
                  <table className="ledger rt">
                    <thead>
                      <tr>
                        <th scope="col">{t("pc.colProduct")}</th>
                        {hasEstimates ? (
                          <>
                            <th scope="col" className="num">{t("dash.colSold")}</th>
                            <th scope="col" className="num">{t("dash.colRev")}</th>
                            <th scope="col" className="num">{t("dash.colGp")}</th>
                          </>
                        ) : (
                          <>
                            <th scope="col" className="num">{t("adv.rowPrice")}</th>
                            <th scope="col" className="num">{t("adv.rowCost")}</th>
                            <th scope="col" className="num">{t("adv.rowProfit")}</th>
                          </>
                        )}
                        <th scope="col" className="num">{t("pc.colMargin")}</th>
                        <th scope="col">{t("rep.status")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ranked.map((r) => (
                        <tr key={r.c.productId}>
                          <td data-label="" className="first font-medium">
                            <div>
                              {r.c.name}
                              <span className="block text-[12.5px] font-normal text-muted">{t(`cat.${catOf.get(r.c.productId)}` as "cat.rice")}</span>
                              {show === "risky" && reasonList(r.c)}
                            </div>
                          </td>
                          {hasEstimates ? (
                            <>
                              <td data-label={t("dash.colSold")} className="num">{r.units === null ? "—" : Math.round(r.units).toLocaleString("en-MY")}</td>
                              <td data-label={t("dash.colRev")} className="num">{r.rev === null ? "—" : money(r.rev)}</td>
                              <td data-label={t("dash.colGp")} className={`num ${r.gp !== null && r.gp < 0 ? "text-loss" : ""}`}>{r.gp === null ? "—" : money(r.gp)}</td>
                            </>
                          ) : (
                            <>
                              <td data-label={t("adv.rowPrice")} className="num">{money(r.c.sellingPrice)}</td>
                              <td data-label={t("adv.rowCost")} className="num">{r.c.hasRecipe ? money(r.c.costPerItem) : "—"}</td>
                              <td data-label={t("adv.rowProfit")} className={`num ${r.c.hasRecipe && r.c.grossProfit < 0 ? "text-loss" : ""}`}>{r.c.hasRecipe ? money(r.c.grossProfit) : "—"}</td>
                            </>
                          )}
                          <td data-label={t("pc.colMargin")} className="num"><MarginPill value={r.c.marginPct} target={target} /></td>
                          <td data-label={t("rep.status")} className={r.c.lowMargin && !isOutlier(r.c) ? "font-semibold text-loss" : ""}>{reasonsOf.has(r.c.productId) ? <RiskyPill /> : t(statusKey(r.c))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section aria-labelledby="rep-ing">
              <h2 id="rep-ing" className="mb-2.5 font-display text-xl font-bold">{t("rep.ingBreak")}</h2>
              <div className="card p-5 max-[760px]:p-[15px]">
                {hasEstimates ? (
                  <>
                    <p className="text-[13.5px] text-muted">{t("rep.ingSub")}</p>
                    <ul className="mt-2.5">
                      {ingRows.map(([name, cost]) => {
                        const share = ingTotal > 0 ? (cost / ingTotal) * 100 : 0;
                        return (
                          <li key={name} className="grid grid-cols-[minmax(110px,1.2fr)_minmax(0,2fr)_116px_52px] items-center gap-2.5 py-1.5 max-[760px]:grid-cols-[minmax(0,1fr)_auto_44px]">
                            <span className="break-words [overflow-wrap:anywhere]" title={name}>{name}</span>
                            <span className="relative h-2.5 rounded-[5px] bg-cream max-[760px]:hidden" aria-hidden="true">
                              <span className="block h-full rounded-[5px] bg-crust" style={{ width: `${share}%` }} />
                            </span>
                            <span className="whitespace-nowrap text-right">{money(cost)}</span>
                            <span className="text-right text-muted">{share.toFixed(0)}%</span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="text-sm text-muted">{t("rep.ingPrompt")}</p>
                )}
              </div>
            </section>

            {/* Whole-menu comparisons only belong to the full report. */}
            {!filtered && (
                  <>
                <section className="grid grid-cols-2 gap-[18px] max-[900px]:grid-cols-1" aria-label={`${t("rep.high")} / ${t("rep.low")}`}>
                  <div className="card p-5 max-[760px]:p-[15px]">
                    <h2 className="mb-1 text-[17px] font-semibold">{t("rep.high")}</h2>
                    {miniTable(sortedByMargin.slice(0, 3))}
                  </div>
                  <div className="card p-5 max-[760px]:p-[15px]">
                    <h2 className="mb-1 text-[17px] font-semibold">{t("rep.low")}</h2>
                    {miniTable(sortedByMargin.slice(-3).reverse())}
                  </div>
                </section>

                <section aria-labelledby="rep-below">
                  <h2 id="rep-below" className="mb-2.5 font-display text-xl font-bold">{t("rep.belowTitle")}</h2>
                  {belowTarget.length > 0 ? (
                    <div className="card p-5 max-[760px]:p-[15px]">
                      {miniTable(belowTarget)}
                    </div>
                  ) : (
                    <p className="card p-5 text-sm text-muted">{t("rep.noneBelow")}</p>
                  )}
                </section>

                <section aria-labelledby="rep-risky">
                  <h2 id="rep-risky" className="mb-2.5 font-display text-xl font-bold">{t("rep.riskyTitle")}</h2>
                  <p className="mb-2.5 text-[13.5px] text-muted">{t("rep.riskyHelp", { target, warn, rise: PRICE_RISE_PCT, shock: RISK_SHOCK_PCT })}</p>
                  {risky.length > 0 ? (
                    <div className="card p-5 max-[760px]:p-[15px]">
                      {miniTable(groups.risky, true)}
                    </div>
                  ) : (
                    <p className="card p-5 text-sm text-muted">{t("rep.emptyRisky")}.</p>
                  )}
                </section>
              </>
            )}

            {show !== "risky" && (
              <section aria-labelledby="rep-recs">
                <h2 id="rep-recs" className="mb-2.5 font-display text-xl font-bold">{t("rep.recs")}</h2>
                <div className="card p-5 max-[760px]:p-[15px]">
                  {recs.length > 0 ? (
                    <>
                    <p className="mb-2.5 text-[13.5px] text-muted">{t("rep.recsSub")}</p>
                    <ul className="flex flex-col gap-2.5 pl-1">
                      {recs.map(({ c, action, large }) => (
                        <li key={c.productId} className="flex flex-wrap items-start gap-x-2.5 gap-y-1">
                          <PriorityPill priority={priorityOf(c, target, warn)} target={target} warn={warn} />
                          <span className="min-w-0 flex-1">
                            {action
                              ? t("rep.recLine", { name: c.name, action, margin: pct(c.marginPct), target })
                              : t("rep.recPlain", { name: c.name, margin: pct(c.marginPct), target })}
                            {large && <span className="block font-semibold text-loss">{t("ai.large")}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    </>
                  ) : (
                    <p className="text-sm text-muted">{t("rep.noRecs")}</p>
                  )}
                  <p className="mt-3 text-[13.5px] text-muted">{t("ai.figures")}.</p>
                </div>
              </section>
            )}
          </>
        )}

        <footer className="border-t border-line pt-3 text-xs text-muted">
          <p>{t("rep.foot")}{hasEstimates && ` ${t("rep.footEst")}`}</p>
          <p className="mt-0.5">{t("rep.saved")}</p>
          <p className="mt-0.5">{t("rep.footMarket", { source: markets.length > 0 ? marketSource : t("pc.notAvailable") })}</p>
        </footer>
      </article>
    </div>
  );
}
