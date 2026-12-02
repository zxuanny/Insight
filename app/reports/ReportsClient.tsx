"use client";

import { costAll, compareWithMarket, effectiveIngredient, isFranchise, isOutlier, marginSummary, marginTarget } from "@/lib/costing/calc";
import { useCostingState } from "@/lib/costing/store";
import type { MarketRef } from "@/lib/costing/types";
import { downloadCsv, toCsv, type Cell } from "@/lib/csv";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { pct, round2, rm, unitPriceLabel } from "../products/format";
import { dateLocale } from "../ui/dates";

export type MarketRow = {
  kind: "ingredient" | "selling";
  name: string;
  unit: string;
  price: number;
  asOf: string | null;
  changePct: number | null;
  change30Pct: number | null;
  monthly: boolean;
};

const today = () => new Date().toISOString().slice(0, 10);
const r2 = (n: number) => round2(n);
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export default function ReportsClient({
  markets,
  marketSource,
  marketRows,
}: {
  markets: MarketRef[];
  marketSource: string;
  marketRows: MarketRow[];
}) {
  const { t, lang } = useI18n();
  const { state } = useCostingState();

  if (!state) return <p className="text-sm text-muted">{t("common.loading")}</p>;

  const target = marginTarget(state);
  const costings = costAll(state);
  const { average, notCounted } = marginSummary(costings);
  const franchise = isFranchise(state);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const shop = state.shopName?.trim();

  const statusKey = (c: (typeof costings)[number]): MessageKey =>
    !c.hasRecipe ? "pc.noRecipe" : !c.complete ? "pc.checkRecipe" : isOutlier(c) ? "hd.checkAmounts" : c.lowMargin ? "rep.sBelow" : "rep.sOk";
  const belowTarget = costings.filter((c) => c.lowMargin && !isOutlier(c));
  const sorted = [...costings].sort((a, b) => (a.marginPct ?? -Infinity) - (b.marginPct ?? -Infinity));
  const dateText = new Date().toLocaleDateString(dateLocale(lang), { day: "numeric", month: "long", year: "numeric" });

  function exportProducts() {
    const rows: Cell[][] = [
      [t("csv.product"), t("csv.price"), t("csv.cost"), t("csv.profit"), t("csv.margin"), t("csv.status"), t("csv.batch")],
      ...sorted.map((c) => [
        c.name,
        r2(c.sellingPrice),
        c.hasRecipe ? r2(c.costPerItem) : null,
        c.hasRecipe ? r2(c.grossProfit) : null,
        r1(c.marginPct),
        t(statusKey(c)),
        c.batchYield,
      ]),
    ];
    downloadCsv(`lakulaba-products-${today()}.csv`, toCsv(rows));
  }

  function exportIngredients() {
    const header: Cell[] = [
      t("csv.ingredient"), t("csv.type"), t("csv.packPrice"), t("csv.packSize"), t("csv.unit"), t("csv.unitCost"),
      ...(franchise ? [t("csv.hq")] : []),
      t("csv.marketItem"), t("csv.marketPrice"), t("csv.marketPack"), t("csv.marketDate"), t("csv.vsMarket"),
    ];
    const rows = [...state!.ingredients]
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
        ];
      });
    downloadCsv(`lakulaba-ingredient-costs-${today()}.csv`, toCsv([header, ...rows]));
  }

  function exportMarket() {
    const rows: Cell[][] = [
      [t("csv.category"), t("csv.mItem"), t("csv.unit"), t("csv.mLatest"), t("csv.mDate"), t("csv.mWeek"), t("csv.m30"), t("csv.mFreq"), t("csv.source")],
      ...marketRows.map((m): Cell[] => [
        t(m.kind === "ingredient" ? "csv.catIngredient" : "csv.catSelling"),
        m.name,
        m.unit,
        r2(m.price),
        m.asOf,
        r1(m.changePct),
        r1(m.change30Pct),
        t(m.monthly ? "csv.freqMonthly" : "csv.freqWeekly"),
        marketSource,
      ]),
    ];
    downloadCsv(`lakulaba-market-prices-${today()}.csv`, toCsv(rows));
  }

  return (
    <div>
      <div className="mb-8 print:hidden">
        <h1 className="page-title">{t("rep.title")}</h1>
        <p className="mt-2 text-muted">{t("rep.sub")}</p>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 print:hidden">
        <section className="card p-5" aria-labelledby="rep-print">
          <h2 id="rep-print" className="section-title">{t("rep.reportTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{t("rep.printHelp")}</p>
          <button type="button" className="btn btn-primary mt-4" onClick={() => window.print()}>
            {t("rep.print")}
          </button>
        </section>
        <section className="card p-5" aria-labelledby="rep-csv">
          <h2 id="rep-csv" className="section-title">{t("rep.exports")}</h2>
          <div className="mt-3 flex flex-col items-start gap-2">
            <button type="button" className="btn" onClick={exportProducts} disabled={state.products.length === 0}>
              {t("rep.csvProducts")}
            </button>
            <button type="button" className="btn" onClick={exportIngredients} disabled={state.ingredients.length === 0}>
              {t("rep.csvIngredients")}
            </button>
            <button type="button" className="btn" onClick={exportMarket} disabled={marketRows.length === 0}>
              {t("rep.csvMarket")}
            </button>
          </div>
          <p className="mt-3 text-xs text-muted">{t("rep.csvNote")}</p>
        </section>
      </div>

      {/* The report. On screen it is a preview; printing shows only this. */}
      <article className="report card p-6 sm:p-8" aria-labelledby="report-title">
        <header className="border-b border-line pb-4">
          <p className="label">{t("app.name")}</p>
          <h2 id="report-title" className="mt-1 font-display text-3xl font-semibold leading-tight">
            {t("rep.reportTitle")}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {[shop, t("rep.generated", { date: dateText })].filter(Boolean).join(" · ")}
          </p>
          {(state.address || state.openingHours) && (
            <p className="mt-0.5 text-sm text-muted">{[state.address, state.openingHours].filter(Boolean).join(" · ")}</p>
          )}
        </header>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {(
            [
              [t("pc.kpiProducts"), String(state.products.length)],
              [t("pc.kpiAvg"), pct(average)],
              [t("rep.target"), `${target}%`],
              [t("rep.belowTarget"), String(belowTarget.length)],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="text-2xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {notCounted > 0 && (
          <p className="mt-2 text-xs text-muted">
            {t(notCounted === 1 ? "pc.notCounted.one" : "pc.notCounted.other", { n: notCounted })}
          </p>
        )}

        {state.products.length === 0 ? (
          <p className="mt-6 text-sm text-muted">{t("rep.empty")}</p>
        ) : (
          <>
            <div className="mt-6 overflow-x-auto">
              <table className="ledger">
                <thead>
                  <tr>
                    <th scope="col">{t("pc.colProduct")}</th>
                    <th scope="col" className="num">{t("pc.colSell")}</th>
                    <th scope="col" className="num">{t("pc.colCost")}</th>
                    <th scope="col" className="num">{t("pc.colProfit")}</th>
                    <th scope="col" className="num">{t("pc.colMargin")}</th>
                    <th scope="col">{t("rep.status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((c) => (
                    <tr key={c.productId}>
                      <td className="font-medium">{c.name}</td>
                      <td className="num">{rm(c.sellingPrice)}</td>
                      <td className="num">{c.hasRecipe ? rm(c.costPerItem) : "—"}</td>
                      <td className={`num ${c.hasRecipe && c.grossProfit < 0 ? "text-loss" : ""}`}>
                        {c.hasRecipe ? rm(c.grossProfit) : "—"}
                      </td>
                      <td className="num">{pct(c.marginPct)}</td>
                      <td className={c.lowMargin && !isOutlier(c) ? "font-semibold text-loss" : ""}>{t(statusKey(c))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {belowTarget.length > 0 && (
              <section className="mt-6" aria-labelledby="rep-attn">
                <h3 id="rep-attn" className="section-title">{t("rep.attention")}</h3>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {belowTarget.map((c) => (
                    <li key={c.productId}>{t("rep.attentionLine", { name: c.name, margin: pct(c.marginPct), target })}</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <footer className="mt-8 border-t border-line pt-3 text-xs text-muted">
          <p>{t("rep.foot")}</p>
          <p className="mt-0.5">{t("rep.saved")}</p>
          <p className="mt-0.5">{t("rep.footMarket", { source: markets.length > 0 ? marketSource : t("pc.notAvailable") })}</p>
        </footer>
      </article>
    </div>
  );
}
