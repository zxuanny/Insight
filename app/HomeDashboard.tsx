"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  PRICE_RISE_PCT,
  riskyProducts,
  WEEKS_PER_MONTH,
  costAll,
  hqVsMarket,
  isFranchise,
  isOutlier,
  marginSummary,
  marginTarget,
  priceForTargetMargin,
  priorityOf,
  usesHqPrice,
  type ProductCosting,
} from "@/lib/costing/calc";
import { withBusinessType } from "@/lib/costing/businessType";
import { notifyOn, pricingTarget, roundingStep, warnPoints } from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import type { BusinessType, Ingredient, MarketRef } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { pct, profitText, rm, rm0, signedPctText } from "./products/format";
import TargetSetting from "./products/TargetSetting";
import { HqNote } from "./ui/BusinessType";
import ChangeText from "./ui/ChangeText";
import FirstVisitNote from "./ui/FirstVisitNote";
import Kpi from "./ui/Kpi";
import MarginPill from "./ui/MarginPill";
import PriorityPill from "./ui/PriorityPill";
import RiskyPill from "./ui/RiskyPill";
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

const SHOW_PRICES = 6;
const SHOW_ATTENTION = 5;

/** Extra profit if every low-margin product moved to its suggested (rounded,
 *  displayed) price, for 100 of each sold. */
function upliftPer100(low: ProductCosting[], target: number, step: number): number {
  return low.reduce((sum, c) => {
    const p = priceForTargetMargin(c.costPerItem, target, step);
    return p === null ? sum : sum + (Math.max(c.sellingPrice, p) - c.sellingPrice) * 100;
  }, 0);
}

/** Table cell that stacks into a labelled row on phones (see .rt in globals.css). */
function Td({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <td data-label={label} className={className}>
      {children}
    </td>
  );
}

const REMINDER_KEY = "lakulaba.reminderAt";

/** Weekly check-in (Settings > Notifications): shown when it was last
 *  dismissed 7 or more days ago. Mounted only once the saved data has
 *  loaded in the browser, so reading localStorage here is safe. */
function WeeklyReminder({ moves, belowCount }: { moves: MarketMove[]; belowCount: number }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => {
    try {
      const last = window.localStorage.getItem(REMINDER_KEY);
      return !last || Date.now() - Date.parse(`${last}T00:00:00Z`) >= 7 * 86_400_000;
    } catch {
      return true;
    }
  });
  if (!open) return null;
  const top = [...moves].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];
  const moved = top && Math.round(top.changePct * 10) !== 0;
  function dismiss() {
    setOpen(false);
    try {
      window.localStorage.setItem(REMINDER_KEY, new Date().toISOString().slice(0, 10));
    } catch {
      // Can't remember it: it hides for this visit only.
    }
  }
  return (
    <div className="notice notice-info flex flex-wrap items-center justify-between gap-x-3 gap-y-1" role="status">
      <span>
        <b>{t("dash.reminderTitle")}.</b>{" "}
        {moved
          ? t("dash.bnReminder", { name: top.name, pct: `${top.changePct > 0 ? "+" : ""}${top.changePct.toFixed(1)}`, n: belowCount })
          : t("dash.bnReminderQuiet", { n: belowCount })}
      </span>
      <button type="button" onClick={dismiss} className="text-action">
        {t("dash.bnDismiss")}
      </button>
    </div>
  );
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
  const hl = (x: ReactNode) => <em className="not-italic text-butter-bright">{x}</em>;
  const { state, update } = useCostingState();

  // Market side (no browser data needed).
  const byMove = [...moves].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  const shownPrices = byMove.slice(0, SHOW_PRICES);
  const risers = moves.filter((m) => m.changePct > PRICE_RISE_PCT);

  if (!state) {
    return <p className="text-sm text-muted">{t("common.loading")}</p>;
  }

  const target = marginTarget(state);
  const warn = warnPoints(state);
  const step = roundingStep(state);
  const pTarget = pricingTarget(state, target);
  const costings = costAll(state);
  const n = costings.length;
  // Average, highest, lowest and the headline count fully costed products
  // with a believable margin only; outliers (margin beyond ±100%, usually a
  // typing mistake) are listed as "Check these products" instead.
  const { counted, notCounted, outliers, average: avgMargin, highest, lowest } = marginSummary(costings);
  const low = costings.filter((c) => c.lowMargin && !isOutlier(c));
  const lowSorted = [...low].sort((a, b) => (a.marginPct as number) - (b.marginPct as number));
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

  function chooseType(bt: BusinessType) {
    update((s) => withBusinessType(s, bt));
  }

  // Estimated monthly figures come only from the owner's own "sold per week"
  // numbers, and only for fully costed products.
  const weeklyOf = new Map(state.products.map((p) => [p.id, p.weeklySales]));
  const rows = costings.map((c) => {
    const weekly = weeklyOf.get(c.productId);
    const ok = weekly !== undefined && c.hasRecipe && c.complete;
    const units = ok ? (weekly as number) * WEEKS_PER_MONTH : null;
    return {
      c,
      units,
      rev: units === null ? null : units * c.sellingPrice,
      cost: units === null ? null : units * c.costPerItem,
      gp: units === null ? null : units * c.grossProfit,
    };
  });
  const estimated = rows.filter((r) => r.units !== null);
  const totRev = estimated.reduce((s, r) => s + (r.rev as number), 0);
  const totCost = estimated.reduce((s, r) => s + (r.cost as number), 0);
  const totGp = totRev - totCost;
  const hasEstimates = estimated.length > 0;

  // Ranking: by estimated monthly gross profit when there are estimates
  // (products without one last), otherwise by margin.
  const ranked = hasEstimates
    ? [...rows].sort((a, b) => (b.gp ?? -Infinity) - (a.gp ?? -Infinity))
    : [...rows].sort((a, b) => (b.c.marginPct ?? -Infinity) - (a.c.marginPct ?? -Infinity));

  const attention = lowSorted.slice(0, SHOW_ATTENTION);
  const riskyCount = riskyProducts(state, costings, markets, warn).length;
  const uplift = upliftPer100(low, pTarget, step);
  const lowList = lowSorted.slice(0, 3).map((c) => c.name).join(", ") + (low.length > 3 ? ` +${low.length - 3}` : "");

  return (
    <div className="flex flex-col gap-[14px]">
      {/* Page header with the two main actions */}
      <div className="mb-1">
        <h1 className="page-title">{t("dash.title")}</h1>
        <p className="mt-1.5 text-[15.5px] text-muted">{t("dash.sub")}</p>
        <div className="mt-3.5 flex flex-wrap items-center gap-3 max-[760px]:[&>*]:flex-1">
          <Link href="/products?add=1" className="btn btn-primary">
            {t("dash.addProduct")}
          </Link>
          <Link href="/products?tab=ai" className="btn">
            {t("dash.viewAdvice")}
          </Link>
        </div>
      </div>

      {/* First visit: ask the business type / say the products are an example. */}
      <FirstVisitNote
        showExample={allExample}
        exampleKind={state.products.some((p) => p.id.startsWith("fr-")) ? "franchise" : "restaurant"}
        businessType={state.businessType}
        onChooseType={chooseType}
      />

      {/* Banners */}
      {low.length > 0 && notifyOn(state, "belowTarget") && (
        <div className="notice notice-info flex flex-wrap items-center gap-x-3 gap-y-1" role="status">
          <span>
            {t(low.length === 1 ? "dash.bnBelow.one" : "dash.bnBelow.other", { n: low.length, target, list: lowList })}
          </span>
          <Link href="/products?tab=ai" className="text-action">
            {t("dash.bnBtn")}
          </Link>
        </div>
      )}
      {notifyOn(state, "reminder") && <WeeklyReminder moves={moves} belowCount={low.length} />}
      {risers.length > 0 && (
        <div className="notice notice-info flex flex-wrap items-center gap-x-3 gap-y-1" role="status">
          <span>{t("dash.bnPrice", { names: risers.map((m) => m.name).join(", "), pct: PRICE_RISE_PCT })}</span>
          <Link href="/market-prices" className="text-action">
            {t("dash.bnMarket")}
          </Link>
        </div>
      )}

      {/* Hero: the story in one sentence (the only dark block) */}
      <section aria-labelledby="headline" className="rounded-[10px] bg-espresso px-7 py-[22px] text-white max-[760px]:px-4 max-[760px]:py-[18px]">
        <p className="text-xs font-medium uppercase tracking-[0.1em] text-espresso-muted">
          {t("dash.eyebrow", { target })}
          {state.shopName?.trim() ? ` · ${state.shopName.trim()}` : ""}
        </p>
        {n === 0 ? (
          <>
            <h2 id="headline" className="mt-2 max-w-3xl font-display text-[28px] font-bold leading-tight max-[760px]:text-[22px]">
              {t("hd.addFirst")}
            </h2>
            <p className="mt-2">
              <Link href="/products?add=1" className="inline-flex min-h-11 items-center font-medium text-butter-bright underline underline-offset-4">
                {t("hd.goProducts")}
              </Link>
            </p>
          </>
        ) : fullyCosted === 0 ? (
          <>
            <h2 id="headline" className="mt-2 max-w-3xl font-display text-[28px] font-bold leading-tight max-[760px]:text-[22px]">
              {t("hd.noneCosted", { n })}
            </h2>
            <p className="max-w-2xl text-[15px] text-[#eadfcf]">
              {t("hd.needEach")}{" "}
              <Link href="/products" className="inline-flex min-h-11 items-center font-medium text-butter-bright underline underline-offset-4">
                {t("hd.goProducts")}
              </Link>
            </p>
          </>
        ) : losing.length > 0 ? (
          <>
            <h2 id="headline" className="mt-2 max-w-3xl font-display text-[28px] font-bold leading-tight max-[760px]:text-[22px]">
              {losing.length === 1
                ? rich("hd.losingOne", { amount: hl(rm(-losing[0].grossProfit)) }, { name: losing[0].name })
                : rich("hd.losingMany", { n: hl(losing.length) })}
            </h2>
            <p className="mt-2 max-w-2xl text-[15px] text-[#eadfcf]">
              {losing.length === 1
                ? t("hd.costsToMake", { cost: rm(losing[0].costPerItem), price: rm(losing[0].sellingPrice) })
                : losing.map((c, i) => (
                    <span key={c.productId}>
                      {i > 0 && " · "}
                      {rich("hd.loses", { amount: <b className="text-white">{rm(-c.grossProfit)}</b> }, { name: c.name })}
                    </span>
                  ))}
              {low.length > losing.length && <> {t("hd.lowSentence", { low: low.length, n, target })}</>}
            </p>
          </>
        ) : low.length > 0 ? (
          <>
            <h2 id="headline" className="mt-2 max-w-3xl font-display text-[28px] font-bold leading-tight max-[760px]:text-[22px]">
              {rich("hd.lowHeadline", { low: hl(low.length) }, { n, target })}
            </h2>
            <p className="mt-2 max-w-2xl text-[15px] text-[#eadfcf]">
              {rich(
                low.length === 1 ? "hd.raising.one" : "hd.raising.other",
                { amount: <b className="text-white">RM {Math.round(uplift).toLocaleString("en-MY")}</b> },
                { target },
              )}
            </p>
          </>
        ) : (
          <>
            <h2 id="headline" className="mt-2 max-w-3xl font-display text-[28px] font-bold leading-tight max-[760px]:text-[22px]">
              {rich("hd.allGood", { n: hl(fullyCosted) }, { target })}
            </h2>
            <p className="mt-2 text-[15px] text-[#eadfcf]">
              {lowest && t("hd.lowestIs", { name: lowest.name, margin: pct(lowest.marginPct) })}
              {notCounted > 0 && <> {notCountedText(notCounted)} {t("hd.missing")}</>}
            </p>
          </>
        )}
      </section>

      {/* KPI row 1: estimated monthly money (from your sold-per-week numbers) and average margin */}
      <dl className="grid grid-cols-4 gap-[14px] max-[900px]:grid-cols-2 max-[420px]:grid-cols-1">
        {hasEstimates ? (
          <>
            <Kpi
              accent="brown"
              label={t("dash.kRev")}
              value={rm0(totRev)}
              note={t("dash.kEstSub", { n: estimated.length, total: n })}
            />
            <Kpi accent="brown" label={t("dash.kCost")} value={rm0(totCost)} note={t("dash.estNote")} />
            <Kpi
              accent="green"
              label={t("dash.kGp")}
              value={<span className="text-gain">{rm0(totGp)}</span>}
              note={t("dash.estNote")}
            />
          </>
        ) : (
          <div className="card col-span-3 flex flex-col justify-center gap-1 px-[18px] py-3.5 max-[900px]:col-span-2 max-[420px]:col-span-1">
            <dt className="text-[13px] font-semibold">{t("dash.estPromptTitle")}</dt>
            <dd className="text-[13.5px] text-muted">{t("dash.estPrompt")}</dd>
            <dd>
              <Link href="/products" className="text-action">
                {t("dash.estLink")}
              </Link>
            </dd>
          </div>
        )}
        <Kpi
          accent="brown"
          label={t("pc.kpiAvg")}
          value={pct(avgMargin)}
          note={
            <>
              {t(fullyCosted === 1 ? "hd.across.one" : "hd.across.other", { n: fullyCosted })}
              {notCounted > 0 && <> · {notCountedText(notCounted)}</>}
              {outliers.length > 0 && (
                <>
                  <br />
                  <span className="text-loss">{t("hd.checkWrong", { names: outliers.map((c) => c.name).join(", ") })}</span>
                </>
              )}
            </>
          }
        />
      </dl>

      {/* KPI row 2: how many, best, worst, below target */}
      <dl className="grid grid-cols-4 gap-[14px] max-[900px]:grid-cols-2 max-[420px]:grid-cols-1">
        <Kpi
          accent="brown"
          label={t("dash.kTotal")}
          value={String(n)}
          note={t("dash.kTotalSub", { n: fullyCosted, i: state.ingredients.length })}
        />
        <Kpi
          accent="green"
          label={t("dash.kHigh")}
          value={<span className="text-gain">{pct(highest?.marginPct ?? null)}</span>}
          note={highest ? t("dash.nameProfit", { name: highest.name, profit: rm(highest.grossProfit) }) : undefined}
        />
        <Kpi
          accent="red"
          label={t("dash.kLow")}
          value={<span className="text-loss">{pct(lowest?.marginPct ?? null)}</span>}
          note={lowest ? t("dash.nameProfit", { name: lowest.name, profit: profitText(lowest.grossProfit, t) }) : undefined}
        />
        <Kpi
          accent="amber"
          label={t("dash.kBelow")}
          value={low.length}
          tone={low.length > 0 ? "loss" : undefined}
          note={t("dash.kBelowSub", { n: fullyCosted })}
        />
      </dl>

      {/* Franchise outlet: our extra KPI and the HQ price check */}
      {franchise && (
        <>
          <dl className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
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
          </dl>
          <section className="card p-5" aria-labelledby="rrp-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="rrp-heading" className="text-[17px] font-semibold">{t("hd.rrpHeading")}</h2>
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
        </>
      )}

      {/* Market moves (left) and attention + target (right), like the prototype's chart | attention row */}
      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-[18px] max-[900px]:grid-cols-1">
        <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="prices-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="prices-heading" className="text-[17px] font-semibold">{t("hd.pricesHeading")}</h2>
            <Link href="/market-prices" className="text-action">{t("hd.marketLink")}</Link>
          </div>
          <p className="mt-1 text-[13.5px] text-muted">
            {latestDate ? `${t("hd.asOf", { date: dayLabel(latestDate, lang) })}. ` : ""}
            {t("hd.national")}
            {isSample && ` ${t("hd.sampleOnly")}`}
          </p>
          <ul className="mt-3 flex flex-col">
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

        <div className="flex flex-col gap-[18px]">
          <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="attn-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="attn-heading" className="text-[17px] font-semibold">{t("dash.attnTitle")}</h2>
              <Link href="/products?tab=ai" className="text-action">{t("dash.attnBtn")} →</Link>
            </div>
            <p className="mt-1 text-[13.5px] text-muted">{t("dash.attnSub")}</p>
            {attention.length > 0 ? (
              <ul className="mt-1.5 flex flex-col">
                {attention.map((c) => {
                  const suggested = priceForTargetMargin(c.costPerItem, pTarget, step);
                  return (
                    <li
                      key={c.productId}
                      className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-[11px] border-b border-line py-[11px] last:border-0 max-[760px]:grid-cols-[36px_minmax(0,1fr)] max-[760px]:[&>:last-child]:col-start-2"
                    >
                      <ProductIcon productId={c.productId} size={36} />
                      <div className="min-w-0">
                        <p className="break-words font-semibold [overflow-wrap:anywhere]" title={c.name}>{c.name}</p>
                        <p className="text-[12.5px] text-muted">
                          {suggested !== null ? t("dash.attnTry", { price: rm(Math.max(c.sellingPrice, suggested)) }) : pct(c.marginPct)}
                        </p>
                      </div>
                      <PriorityPill priority={priorityOf(c, target, warn)} target={target} warn={warn} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3.5 text-sm text-muted">{t("dash.attnNone")}</p>
            )}
            {fullyCosted > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 border-t border-line pt-2.5">
                <RiskyPill />
                <span className="min-w-0 flex-1 text-[13.5px]">
                  {riskyCount === 0 ? t("rep.emptyRisky") : t(riskyCount === 1 ? "dash.risky.one" : "dash.risky.other", { n: riskyCount })}
                </span>
                <Link href="/reports?show=risky" className="text-action">{t("dash.riskyLink")} →</Link>
              </div>
            )}
          </section>

          <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="tgt-heading">
            <h2 id="tgt-heading" className="text-[17px] font-semibold">{t("dash.tgtTitle")}</h2>
            <p className="mt-1 text-[13.5px] text-muted">{t("dash.tgtHelp")}</p>
            <div className="mt-3">
              <TargetSetting value={target} onChange={(p) => update((s) => ({ ...s, targetMarginPct: p }))} />
            </div>
          </section>
        </div>
      </div>

      {/* Ranking table (stacked cards on phones) */}
      {n > 0 && (
        <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="rank-heading">
          <h2 id="rank-heading" className="text-[17px] font-semibold">
            {t(hasEstimates ? "dash.rankTitle" : "dash.rankMarginTitle")}
          </h2>
          <p className="mt-1 text-[13.5px] text-muted">{t(hasEstimates ? "dash.rankSub" : "dash.rankMarginSub")}</p>
          <div className="mt-2 overflow-x-auto max-[760px]:overflow-visible">
            <table className="ledger rt">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t("pc.colProduct")}</th>
                  {hasEstimates ? (
                    <>
                      <th scope="col" className="num">{t("dash.colSold")}</th>
                      <th scope="col" className="num">{t("dash.colRev")}</th>
                      <th scope="col" className="num">{t("dash.colGp")}</th>
                    </>
                  ) : (
                    <>
                      <th scope="col" className="num">{t("pc.colSell")}</th>
                      <th scope="col" className="num">{t("pc.colCost")}</th>
                      <th scope="col" className="num">{t("pc.colProfit")}</th>
                    </>
                  )}
                  <th scope="col" className="num">{t("pc.colMargin")}</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((r, i) => (
                  <tr key={r.c.productId}>
                    <Td label="#">
                      <span className="inline-grid h-7 w-7 place-items-center rounded-full bg-crust-soft text-[13px] font-semibold text-accent">
                        {i + 1}
                      </span>
                    </Td>
                    <Td label="" className="first">
                      <span className="flex items-center gap-2.5 font-semibold">
                        <ProductIcon productId={r.c.productId} size={32} />
                        {r.c.name}
                      </span>
                    </Td>
                    {hasEstimates ? (
                      <>
                        <Td label={t("dash.colSold")} className="num">{r.units === null ? "—" : Math.round(r.units).toLocaleString("en-MY")}</Td>
                        <Td label={t("dash.colRev")} className="num">{r.rev === null ? "—" : rm0(r.rev)}</Td>
                        <Td label={t("dash.colGp")} className={`num ${r.gp !== null && r.gp < 0 ? "text-loss" : ""}`}>{r.gp === null ? "—" : rm0(r.gp)}</Td>
                      </>
                    ) : (
                      <>
                        <Td label={t("pc.colSell")} className="num">{rm(r.c.sellingPrice)}</Td>
                        <Td label={t("pc.colCost")} className="num">{r.c.hasRecipe ? rm(r.c.costPerItem) : "—"}</Td>
                        <Td label={t("pc.colProfit")} className={`num ${r.c.hasRecipe && r.c.grossProfit < 0 ? "text-loss" : ""}`}>
                          {r.c.hasRecipe ? rm(r.c.grossProfit) : "—"}
                        </Td>
                      </>
                    )}
                    <Td label={t("pc.colMargin")} className="num">
                      <MarginPill value={r.c.marginPct} target={target} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
