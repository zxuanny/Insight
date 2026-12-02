"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  costAll,
  hqVsMarket,
  isFranchise,
  isOutlier,
  marginSummary,
  marginTarget,
  priorityOf,
  usesHqPrice,
  type ProductCosting,
} from "@/lib/costing/calc";
import { franchiseDemoState } from "@/lib/costing/demo";
import { settingsOf, warnPoints } from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import type { BusinessType, Ingredient, MarketRef } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { pct, profitText, rm, signedPctText } from "./products/format";
import { HqNote } from "./ui/BusinessType";
import ChangeText from "./ui/ChangeText";
import CostBar, { CostBarLegend } from "./ui/CostBar";
import FirstVisitNote from "./ui/FirstVisitNote";
import Kpi from "./ui/Kpi";
import MarginPill from "./ui/MarginPill";
import PriorityPill from "./ui/PriorityPill";
import ProductIcon from "./ui/ProductIcon";
import Sparkline from "./ui/Sparkline";
import { dayLabel } from "./ui/dates";

export type MarketMove = {
  name: string;
  unit: string;
  price: number;
  changePct: number;
  history: { date: string; price: number }[];
};

const SHOW_PRODUCTS = 5;
const SHOW_PRICES = 6;

/** Extra profit if every low-margin product were priced to reach exactly
 *  the target margin, for 100 of each sold. */
function upliftPer100(low: ProductCosting[], target: number): number {
  return low.reduce((sum, c) => sum + (c.costPerItem / (1 - target / 100) - c.sellingPrice) * 100, 0);
}

export default function HomeDashboard({
  moves,
  latestDate,
  windowStart,
  isSample,
  markets,
}: {
  moves: MarketMove[];
  latestDate: string | null;
  windowStart: string | null;
  isSample: boolean;
  /** KPDN market prices, for "Paying above market" (franchise). */
  markets: MarketRef[];
}) {
  const { t, lang, rich } = useI18n();
  const notCountedText = (k: number) => t(k === 1 ? "pc.notCounted.one" : "pc.notCounted.other", { n: k });
  const hl = (x: ReactNode) => <span className="text-butter-bright">{x}</span>;
  const { state, update } = useCostingState();
  const [showAll, setShowAll] = useState(false);

  // Market side (no browser data needed).
  const byMove = [...moves].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  const biggest = byMove.find((m) => Math.round(m.changePct * 10) !== 0) ?? null;
  const shownPrices = byMove.slice(0, SHOW_PRICES);

  if (!state) {
    return <p className="text-sm text-muted">{t("common.loading")}</p>;
  }

  const target = marginTarget(state);
  const warn = warnPoints(state);
  const costings = costAll(state);
  const n = costings.length;
  // Average, highest, lowest and the headline count fully costed products
  // with a believable margin only; outliers (margin beyond ±100%, usually a
  // typing mistake) are listed as "Check these products" instead.
  const { counted, notCounted, outliers, average: avgMargin, highest, lowest } = marginSummary(costings);
  const low = costings.filter((c) => c.lowMargin && !isOutlier(c));
  // Selling below cost: said first, by name.
  const losing = counted.filter((c) => Math.round(c.grossProfit * 100) < 0).sort((a, b) => a.grossProfit - b.grossProfit);
  const fullyCosted = counted.length;

  // Franchise outlet: HQ-supplied ingredients dearer than the KPDN price, and
  // products priced above HQ's recommendation (a recommendation, not a rule).
  const franchise = isFranchise(state);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const hqSupplied = state.ingredients.filter((i) => usesHqPrice(i, franchise));
  const hqCompared = hqSupplied
    .map((i) => ({ ing: i, diff: i.marketGroup ? hqVsMarket(i, marketByGroup.get(i.marketGroup)) : null }))
    .filter((x): x is { ing: Ingredient; diff: number } => x.diff !== null);
  const payingAbove = hqCompared.filter((x) => Math.round(x.diff) > 0).sort((a, b) => b.diff - a.diff);
  const aboveRrp = franchise
    ? state.products.filter((p) => typeof p.hqRecommendedPrice === "number" && p.hqRecommendedPrice > 0 && p.sellingPrice > p.hqRecommendedPrice)
    : [];
  const allExample = n > 0 && state.products.every((p) => p.demo);

  function chooseType(t: BusinessType) {
    update((s) => {
      // Still the untouched sample bakery and a franchise outlet chosen: show
      // the sample outlet instead (nothing of the user's is replaced).
      const untouchedBakery =
        s.products.length > 0 && s.products.every((p) => p.demo) && s.ingredients.every((i) => i.demo) && !s.products.some((p) => p.id.startsWith("fr-"));
      if (t === "franchise" && untouchedBakery) return { ...franchiseDemoState(), ...settingsOf(s), businessType: "franchise" };
      return { ...s, businessType: t };
    });
  }
  // Products without a known margin (no price or no recipe) come first.
  const lowestFirst = [...costings].sort((a, b) => (a.marginPct ?? -Infinity) - (b.marginPct ?? -Infinity));
  const uplift = upliftPer100(low, target);
  const shownProducts = showAll ? lowestFirst : lowestFirst.slice(0, SHOW_PRODUCTS);

  const avgNote = (
    <>
      {t(fullyCosted === 1 ? "hd.across.one" : "hd.across.other", { n: fullyCosted })}
      {notCounted > 0 && <> · {notCountedText(notCounted)}</>}
      {highest && (
        <>
          <br />
          {t("hd.highest", { name: highest.name, margin: pct(highest.marginPct), profit: profitText(highest.grossProfit, t) })}
        </>
      )}
      {outliers.length > 0 && (
        <>
          <br />
          <span className="text-loss">
            {t("hd.checkWrong", { names: outliers.map((c) => c.name).join(", ") })}
          </span>
        </>
      )}
    </>
  );
  const lowNote = (
    <>
      {low.length > 0 ? low.map((c) => c.name).join(", ") : t("common.none")}
      {lowest && (
        <>
          <br />
          {t("hd.lowest", { name: lowest.name, margin: pct(lowest.marginPct), profit: profitText(lowest.grossProfit, t) })}
        </>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-8">
      {/* First visit: say the products are an example, not hers. */}
      <FirstVisitNote
        showExample={allExample}
        exampleKind={state.products.some((p) => p.id.startsWith("fr-")) ? "franchise" : "bakery"}
        businessType={state.businessType}
        onChooseType={chooseType}
      />

      {/* 1. The story in one sentence */}
      {/* The only dark block on the page. */}
      <section aria-labelledby="headline" className="rounded-lg bg-espresso px-6 py-8 text-cream sm:px-10 sm:py-10">
        {latestDate && (
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-espresso-muted">
            {t("hd.asOf", { date: dayLabel(latestDate, lang) })}
          </p>
        )}
        {n === 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              {t("hd.addFirst")}
            </h1>
            <p className="mt-4 text-lg">
              <Link href="/products" className="inline-flex min-h-10 items-center font-medium text-butter-bright underline underline-offset-4">
                {t("hd.goProducts")}
              </Link>
            </p>
          </>
        ) : fullyCosted === 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              {t("hd.noneCosted", { n })}
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-espresso-muted">
              {t("hd.needEach")}{" "}
              <Link href="/products" className="inline-flex min-h-10 items-center font-medium text-butter-bright underline underline-offset-4">
                {t("hd.goProducts")}
              </Link>
            </p>
          </>
        ) : losing.length > 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              {losing.length === 1
                ? rich("hd.losingOne", { amount: hl(rm(-losing[0].grossProfit)) }, { name: losing[0].name })
                : rich("hd.losingMany", { n: hl(losing.length) })}
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-espresso-muted">
              {losing.length === 1 ? (
                t("hd.costsToMake", { cost: rm(losing[0].costPerItem), price: rm(losing[0].sellingPrice) })
              ) : (
                losing.map((c, i) => (
                  <span key={c.productId}>
                    {i > 0 && " · "}
                    {rich("hd.loses", { amount: <strong className="font-semibold text-cream">{rm(-c.grossProfit)}</strong> }, { name: c.name })}
                  </span>
                ))
              )}
              {low.length > losing.length && (
                <> {t("hd.lowSentence", { low: low.length, n, target })}</>
              )}
            </p>
          </>
        ) : low.length > 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              {rich("hd.lowHeadline", { low: hl(low.length) }, { n, target })}
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-espresso-muted">
              {rich(
                low.length === 1 ? "hd.raising.one" : "hd.raising.other",
                { amount: <strong className="font-semibold text-cream">RM {Math.round(uplift).toLocaleString("en-MY")}</strong> },
                { target },
              )}
            </p>
          </>
        ) : (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              {rich("hd.allGood", { n: hl(fullyCosted) }, { target })}
            </h1>
            <p className="mt-4 text-lg text-espresso-muted">
              {lowest && t("hd.lowestIs", { name: lowest.name, margin: pct(lowest.marginPct) })}
              {notCounted > 0 && <> {notCountedText(notCounted)} {t("hd.missing")}</>}
            </p>
          </>
        )}
      </section>

      {/* 2. Three numbers (four for a franchise outlet) */}
      <dl className={`grid grid-cols-1 gap-4 ${franchise ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
        <Kpi
          accent="brown"
          label={t("pc.kpiAvg")}
          value={pct(avgMargin)}
          note={avgNote}
        />
        <Kpi
          accent="rise"
          label={t("hd.kpiBelow", { target })}
          value={
            <>
              {low.length}
              <span className="ml-1.5 text-base font-normal text-muted">{t("hd.ofN", { n })}</span>
            </>
          }
          tone={low.length > 0 ? "loss" : undefined}
          note={lowNote}
        />
        <Kpi
          accent="green"
          label={t("hd.kpiMove")}
          value={biggest ? <ChangeText pct={biggest.changePct} className="font-semibold" /> : "—"}
          note={biggest ? t("hd.moveNote", { name: biggest.name, price: rm(biggest.price), unit: biggest.unit }) : t("hd.noMove")}
        />
        {franchise && (
          <Kpi
            accent="rise"
            label={t("hd.kpiAbove")}
            value={
              <>
                {payingAbove.length}
                <span className="ml-1.5 text-base font-normal text-muted">{t("hd.ofN", { n: hqCompared.length })}</span>
              </>
            }
            tone={payingAbove.length > 0 ? "loss" : undefined}
            note={
              hqCompared.length === 0
                ? t("hd.noHqCompare")
                : payingAbove.length === 0
                  ? t("hd.noneAbove")
                  : t("hd.someAbove", {
                      list: `${payingAbove
                        .slice(0, 3)
                        .map((x) => `${x.ing.name} +${Math.round(x.diff)}%`)
                        .join(", ")}${payingAbove.length > 3 ? ", …" : ""}`,
                    })
            }
          />
        )}
      </dl>

      {franchise && (
        <section className="card p-5 sm:p-6" aria-labelledby="rrp-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="rrp-heading" className="section-title">{t("hd.rrpHeading")}</h2>
            <Link href="/products?tab=ai" className="text-action">{t("hd.canRaise")}</Link>
          </div>
          {aboveRrp.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t("hd.noneAboveRrp")}</p>
          ) : (
            <ul className="mt-3 flex flex-col">
              {aboveRrp.map((p) => (
                <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line py-2.5 last:border-0">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-sm text-muted">
                    {t("pc.hqLine", { sell: rm(p.sellingPrice), rrp: rm(p.hqRecommendedPrice as number) })} (
                    {signedPctText(p.sellingPrice, p.hqRecommendedPrice as number, t)})
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            <HqNote />
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* 3. Lowest margins as bars */}
        <section className="card p-5 sm:p-6 lg:col-span-3" aria-labelledby="lowest-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="lowest-heading" className="section-title">{t("hd.lowestHeading")}</h2>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/products?tab=ai" className="text-action">{t("hd.pricingAdvice")}</Link>
              <Link href="/products" className="text-action">{t("hd.allProducts")}</Link>
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">{t("hd.barExplain")}</p>
          <div className="mt-3">
            <CostBarLegend target={target} />
          </div>

          {n === 0 ? (
            <p className="mt-6 text-sm text-muted">{t("hd.noProducts")}</p>
          ) : (
            <ul id="lowest-list" className="mt-5 flex flex-col gap-5">
              {shownProducts.map((c, idx) => (
                <li key={c.productId}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2.5 font-medium">
                      <ProductIcon productId={c.productId} />
                      <span>
                        {c.name}
                        {!c.hasRecipe ? (
                          <span className="tag tag-loss ml-2">{t("pc.noRecipe")}</span>
                        ) : !c.complete ? (
                          <span className="tag tag-loss ml-2">{t("pc.checkRecipe")}</span>
                        ) : (
                          isOutlier(c) && <span className="tag tag-loss ml-2">{t("hd.checkAmounts")}</span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <PriorityPill priority={priorityOf(c, target, warn)} target={target} warn={warn} />
                      <MarginPill value={c.marginPct} target={target} />
                    </span>
                  </div>
                  <div className="mt-2 pl-10">
                    <CostBar
                      price={c.sellingPrice}
                      cost={c.hasRecipe ? c.costPerItem : null}
                      target={target}
                      name={c.name}
                      delay={idx * 80}
                    />
                  </div>
                  <p className="mt-1.5 pl-10 text-xs text-muted">
                    {t("hd.sellsLine", {
                      price: rm(c.sellingPrice),
                      cost: c.hasRecipe ? rm(c.costPerItem) : "—",
                      profit: c.hasRecipe ? profitText(c.grossProfit, t) : t("money.profitDash"),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {n > SHOW_PRODUCTS && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              aria-controls="lowest-list"
              className="text-action mt-5"
            >
              {showAll ? t("hd.showOnly", { n: SHOW_PRODUCTS }) : t("hd.showAll", { n })}
            </button>
          )}
        </section>

        {/* 4. Ingredient prices */}
        <section className="card p-5 sm:p-6 lg:col-span-2" aria-labelledby="prices-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="prices-heading" className="section-title">{t("hd.pricesHeading")}</h2>
            <Link href="/market-prices" className="text-action">{t("hd.marketLink")}</Link>
          </div>
          <p className="mt-1 text-sm text-muted">
            {t("hd.national")}{isSample && ` ${t("hd.sampleOnly")}`}
          </p>
          <ul className="mt-4 flex flex-col">
            {shownPrices.map((m) => (
              <li key={m.name} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-muted">
                    {rm(m.price)} / {m.unit}
                  </p>
                </div>
                <Sparkline
                  history={m.history}
                  windowStart={windowStart ?? undefined}
                  windowEnd={latestDate ?? undefined}
                  width={72}
                  height={26}
                  trendPct={m.changePct}
                  label={t("hd.sparkLabel", { name: m.name, from: `RM ${m.history[0]?.price.toFixed(2)}`, to: `RM ${m.history.at(-1)?.price.toFixed(2)}` })}
                />
                <ChangeText pct={m.changePct} className="w-20 text-right text-sm" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
