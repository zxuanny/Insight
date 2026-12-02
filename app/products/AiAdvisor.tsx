"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  indexIngredients,
  isFranchise,
  isValidTarget,
  marginPct,
  marginSummary,
  monthlyGross,
  priceForTargetMargin,
  priorityOf,
  raiseCheck,
  type Priority,
  type ProductCosting,
  type RaiseCheck,
} from "@/lib/costing/calc";
import { HqNote, VERDICT_TONE } from "../ui/BusinessType";
import MarginPill from "../ui/MarginPill";
import PriorityPill from "../ui/PriorityPill";
import ProductIcon from "../ui/ProductIcon";
import { pricingTarget, roundingStep, warnPoints } from "@/lib/costing/settings";
import { useI18n, type Translate } from "@/lib/i18n/I18nProvider";
import {
  buildAnalyzeRequest,
  type AnalyzeErrorCode,
  type AnalyzeResponse,
  type AnalyzedProduct,
} from "@/lib/costing/analysis";
import type { CostingState, MarketRef } from "@/lib/costing/types";
import { pct, rm, signedPctText, signedRm0 } from "./format";
import { ApplyStatus, useConfirmApply } from "./useConfirmApply";

/** Share of the cut applied in the "price + saving" column. */
const SAVING_PCT = 10;

const PRIO_ORDER: Record<Priority, number> = { high: 0, medium: 1, good: 2 };
const PRIO_BORDER: Record<Priority, string> = {
  high: "border-l-loss",
  medium: "border-l-butter",
  good: "border-l-gain",
};

type Money = { price: number; cost: number; profit: number; margin: number | null };

/** Everything a product card shows as numbers. All of it is plain arithmetic
 *  on the saved costing (calc.ts); the AI only adds words around it. */
function numbersFor(c: ProductCosting, target: number, step: number, priceTarget: number) {
  const cur: Money = { price: c.sellingPrice, cost: c.costPerItem, profit: c.grossProfit, margin: c.marginPct };
  const below = c.marginPct !== null && c.marginPct < target;
  // Ingredients (packaging left out) by cost per item, biggest first.
  const parts = c.lines
    .filter((l) => !l.isPackaging && l.cost !== null && (l.cost as number) > 0)
    .map((l) => ({ name: l.ingredientName, perItem: (l.cost as number) / c.batchYield }))
    .sort((a, b) => b.perItem - a.perItem);
  const top = parts[0] ?? null;
  const saving = top ? (top.perItem * SAVING_PCT) / 100 : 0;
  const reach = (cost: number) => {
    const p = priceForTargetMargin(cost, priceTarget, step);
    return below && p !== null ? Math.max(c.sellingPrice, p) : c.sellingPrice;
  };
  const money = (price: number, cost: number): Money => ({
    price,
    cost,
    profit: price - cost,
    margin: marginPct(price, cost),
  });
  const sp = reach(c.costPerItem);
  const sp2 = reach(c.costPerItem - saving);
  return {
    below,
    top,
    topShare: top && c.batchCost > 0 ? ((top.perItem * c.batchYield) / c.batchCost) * 100 : 0,
    saving,
    sp,
    rise: sp - c.sellingPrice,
    risePct: c.sellingPrice > 0 ? (sp / c.sellingPrice - 1) * 100 : 0,
    cur,
    cmpPrice: money(sp, c.costPerItem),
    both: money(sp2, c.costPerItem - saving),
  };
}

function ApplyButton({ label, price, onApply }: { label: string; price: number; onApply: (price: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => onApply(price)}
      className="btn btn-sm"
      aria-label={`${label} ${rm(price)}`}
    >
      {label}
    </button>
  );
}

/** Browser-side limit: a little longer than the server's 30 s limit for the
 *  whole model chain, so the server's own timeout message normally arrives first. */
const CLIENT_TIMEOUT_MS = 35_000;

const ERROR_CODES: readonly AnalyzeErrorCode[] = [
  "missing_key",
  "bad_request",
  "timeout",
  "rate_limit",
  "network",
  "bad_response",
  "provider_error",
];

type Failure = Extract<AnalyzeResponse, { ok: false }>;
/** A failure with `local` set was worded here (already in the app language);
 *  the server's own detail text is English only. */
type LocalResponse = AnalyzeResponse | (Failure & { local: true });

/** POST /api/analyze and always resolve to an AnalyzeResponse: network
 *  errors, timeouts and non-JSON answers become { ok: false }. */
async function requestAnalysis(body: unknown, t: Translate): Promise<LocalResponse> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    clearTimeout(timer);
    return ctrl.signal.aborted
      ? { ok: false, error: "timeout", message: t("ai.msgTimeout"), local: true }
      : { ok: false, error: "network", message: t("ai.msgNetwork"), local: true };
  }
  try {
    const data = (await res.json()) as Partial<AnalyzeResponse> | null;
    if (data && data.ok === true && Array.isArray(data.products)) return data as AnalyzeResponse;
    if (data && data.ok === false && typeof data.error === "string" && ERROR_CODES.includes(data.error as AnalyzeErrorCode)) {
      return data as Failure;
    }
    return {
      ok: false,
      error: res.status === 429 ? "rate_limit" : "bad_response",
      message: t("ai.msgUnexpected", { status: res.status }), local: true,
    };
  } catch {
    return ctrl.signal.aborted
      ? { ok: false, error: "timeout", message: t("ai.msgTimeout"), local: true }
      : { ok: false, error: res.status === 429 ? "rate_limit" : "bad_response", message: t("ai.msgUnexpected", { status: res.status }), local: true };
  } finally {
    clearTimeout(timer);
  }
}

export default function AiAdvisor({
  state,
  costings,
  markets,
  target,
  onApplyPrice,
}: {
  state: CostingState;
  costings: ProductCosting[];
  markets: MarketRef[];
  /** The healthy margin target (one setting for the whole app, set on the Settings page). */
  target: number;
  /** Save a new selling price for a product (localStorage). */
  onApplyPrice: (productId: string, price: number) => void;
}) {
  const { t, lang: language } = useI18n();
  const [loading, setLoading] = useState(false);
  // Show every priority, or only High / Medium / Good.
  const [prioFilter, setPrioFilter] = useState<"all" | Priority>("all");
  // Progress step while analysing: 0 checking, 1 writing, 2 still writing.
  const [phase, setPhase] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [result, setResult] = useState<LocalResponse | null>(null);
  // Prices applied since the advice on screen was written.
  const [stale, setStale] = useState(false);
  const { message: applied, run: confirmApply, dialog } = useConfirmApply();

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const step = roundingStep(state);
  const pTarget = pricingTarget(state, target);
  const validTarget = isValidTarget(target);
  // Only fully costed products are analysed, like the average/highest/lowest.
  const { counted: priced, notCounted } = marginSummary(costings);
  const canRun = validTarget && priced.length > 0;

  async function analyze() {
    if (!canRun || loading) return;
    setLoading(true);
    setPhase(0);
    // Honest, time-based steps: the request itself has no progress events.
    timers.current = [setTimeout(() => setPhase(1), 2500), setTimeout(() => setPhase(2), 14000)];
    setResult(null);
    setStale(false);
    try {
      const body = buildAnalyzeRequest(state, priced, markets, language, target, step, pTarget);
      setResult(await requestAnalysis(body, t));
    } catch {
      setResult({ ok: false, error: "bad_request", message: t("ai.msgPrepare"), local: true });
    } finally {
      timers.current.forEach(clearTimeout);
      setLoading(false);
    }
  }

  /** "Apply": confirm → save → success message, same flow as What-if "Use this price". */
  async function applyPrice(productId: string | undefined, price: number) {
    const product = state.products.find((p) => p.id === productId);
    if (!product || !Number.isFinite(price) || !(price > 0)) return;
    const done = await confirmApply(
      {
        title: t("ai.confirmTitle", { name: product.name, from: rm(product.sellingPrice), to: rm(price) }),
        body: t("ai.confirmBody"),
        confirmLabel: t("ai.confirmYes"),
        cancelLabel: t("common.cancel"),
      },
      () => onApplyPrice(product.id, price),
      t("ai.success", { name: product.name, price: rm(price) }),
    );
    if (done && result?.ok) setStale(true);
  }

  const progressText =
    phase === 0
      ? t(priced.length === 1 ? "ai.progress0.one" : "ai.progress0.other", { n: priced.length })
      : t(phase === 1 ? "ai.progress1" : "ai.progress2");
  // Advice written before the language was switched stays in its own language.
  const wrongLang = result?.ok === true && result.language !== language;

  // Franchise: "Can I raise my price?" for every fully costed product (code only).
  const franchise = isFranchise(state);
  const rawById = indexIngredients(state.ingredients);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const checks: RaiseCheck[] =
    franchise && validTarget
      ? priced
          .map((c) => {
            const p = state.products.find((x) => x.id === c.productId);
            return p ? raiseCheck(p, c, rawById, marketByGroup, target, step) : null;
          })
          .filter((x): x is RaiseCheck => x !== null)
          .sort((a, b) => a.marginPct - b.marginPct)
      : [];

  const warn = warnPoints(state);
  const prioOf = (c: ProductCosting) => (validTarget ? priorityOf(c, target, warn) : null);
  const prioCounts: Record<Priority, number> = { high: 0, medium: 0, good: 0 };
  for (const c of priced) {
    const pr = prioOf(c);
    if (pr) prioCounts[pr]++;
  }
  const costById = new Map(priced.map((c) => [c.productId, c]));
  // High first, then Medium, then Good; lowest margin first inside each.
  const ordered = [...priced].sort(
    (a, b) =>
      PRIO_ORDER[prioOf(a) ?? "good"] - PRIO_ORDER[prioOf(b) ?? "good"] ||
      (a.marginPct as number) - (b.marginPct as number),
  );
  const shown = ordered.filter((c) => prioFilter === "all" || prioOf(c) === prioFilter);
  const shownChecks = checks.filter(
    (r) => prioFilter === "all" || prioOf(costById.get(r.productId) as ProductCosting) === prioFilter,
  );
  const aiById = new Map<string, AnalyzedProduct>(
    result?.ok ? result.products.flatMap((p) => (p.id ? [[p.id, p] as [string, AnalyzedProduct]] : [])) : [],
  );
  const weeklyOf = (id: string) => state.products.find((p) => p.id === id)?.weeklySales;
  const categoryOf = (id: string) => state.products.find((p) => p.id === id)?.category ?? "other";

  return (
    <div className="flex flex-col gap-[18px]" lang={language}>
      {/* What the AI does and does not do, plus the run button */}
      <div className="card p-5 max-[760px]:p-[15px]">
        <p className="notice notice-info !mb-0">{t("ai.intro")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <button type="button" onClick={analyze} disabled={loading || !canRun} aria-busy={loading} className="btn btn-primary max-[760px]:w-full">
            {loading ? progressText : t("ai.run")}
          </button>
          <p className="text-sm text-muted">
            {t("ai.targetNow", { target })}{" "}
            <Link href="/settings" className="text-action">
              {t("pc.changeInSettings")}
            </Link>
          </p>
        </div>
        {loading && (
          <p role="status" className="mt-3 text-sm text-muted">
            {progressText}
          </p>
        )}
        {priced.length === 0 && <p className="mt-3 text-sm text-muted">{t("ai.needProduct")}</p>}
        {notCounted > 0 && <p className="mt-3 text-sm text-muted">{t("ai.notCounted." + (notCounted === 1 ? "one" : "other") as "ai.notCounted.one", { n: notCounted })}</p>}
        {franchise && (
          <div className="mt-3">
            <HqNote />
          </div>
        )}
      </div>

      {priced.length === 0 ? (
        <div className="card p-7 text-center text-muted">
          <p>{t("ai.needProduct")}</p>
          <p className="mt-3">
            <Link href="/products" className="btn btn-primary">
              {t("adv.openCosting")}
            </Link>
          </p>
        </div>
      ) : (
        <>
          {/* Errors, outdated and language notices */}
          {result && !result.ok && (
            <div role="alert" className={`notice ${result.error === "missing_key" ? "notice-info" : "notice-err"} !mb-0`}>
              <p className="font-semibold">{t(`ai.err.${result.error}` as "ai.err.timeout")}</p>
              <p className="mt-1 font-normal">
                {language === "en" || "local" in result ? `${result.message} ` : ""}
                {t("ai.stillCorrect")}
              </p>
              {result.error === "missing_key" && !!result.missing?.length && (
                <p className="mt-2 text-xs font-normal">
                  {t("ai.addKeys")}{" "}
                  {result.missing.map((name, i) => (
                    <span key={name}>
                      {i > 0 && ", "}
                      <code className="rounded bg-surface px-1 text-ink">{name}</code>
                    </span>
                  ))}
                </p>
              )}
              <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn btn-sm mt-3">
                {loading ? progressText : t("ai.tryAgain")}
              </button>
            </div>
          )}
          {result?.ok && wrongLang && (
            <div className="notice notice-info !mb-0 flex flex-wrap items-center justify-between gap-3">
              <p>
                {t("ai.wrongLang", {
                  written: t(result.language === "ms" ? "lang.ms" : "lang.en"),
                  now: t(language === "ms" ? "lang.ms" : "lang.en"),
                })}
              </p>
              <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn btn-sm">
                {loading ? progressText : t("ai.runAgain")}
              </button>
            </div>
          )}
          {result?.ok && stale && (
            <div className="notice notice-info !mb-0 flex flex-wrap items-center justify-between gap-3">
              <p>{t("ai.staleMsg")}</p>
              <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn btn-sm">
                {loading ? progressText : t("ai.runAgain")}
              </button>
            </div>
          )}
          {result?.ok && result.summary && (
            <div className={`card p-5 max-[760px]:p-[15px] ${stale ? "opacity-60" : ""}`}>
              <h2 className="text-[17px] font-semibold">{t("adv.summaryTitle")}</h2>
              <p className="mt-1.5 leading-relaxed">{result.summary}</p>
            </div>
          )}

          {/* Priority filter tabs */}
          {validTarget && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("prio.label")}>
              {(["all", "high", "medium", "good"] as const).map((k) => (
                <button key={k} type="button" className="tab" aria-pressed={prioFilter === k} onClick={() => setPrioFilter(k)}>
                  {t(k === "all" ? "prio.all" : (`prio.${k}` as "prio.high"))} ({k === "all" ? priced.length : prioCounts[k]})
                </button>
              ))}
            </div>
          )}

          {/* Franchise: can I raise my price? (code only) */}
          {shownChecks.length > 0 && (
            <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="raise-heading">
              <h2 id="raise-heading" className="text-[17px] font-semibold">
                {t("ai.raiseTitle")}
              </h2>
              <p className="mt-1 text-[13.5px] text-muted">{t("ai.raiseNote")}</p>
              <ul className="mt-3 flex flex-col divide-y divide-line">
                {shownChecks.map((r) => {
                  const rrpDiff =
                    r.hqRecommendedPrice !== null
                      ? Math.round(r.sellingVsRrpPct as number) === 0
                        ? t("common.same")
                        : signedPctText(r.sellingPrice, r.hqRecommendedPrice, t)
                      : null;
                  return (
                    <li key={r.productId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{r.name}</span>
                        <span className={`pill ${VERDICT_TONE[r.verdict]}`}>{t(`verdict.${r.verdict}` as "verdict.no_change")}</span>
                      </div>
                      <ul className="flex flex-col gap-0.5 text-xs text-muted">
                        <li>{t("ai.marginVsTarget", { margin: pct(r.marginPct), target: r.targetPct })}</li>
                        <li>{r.priceNeeded === null ? t("ai.atTargetNow") : t("ai.needed", { price: rm(r.priceNeeded) })}</li>
                        <li>
                          {r.hqRecommendedPrice === null
                            ? t("ai.noRrp")
                            : t("ai.rrpLine", { sell: rm(r.sellingPrice), rrp: rm(r.hqRecommendedPrice), diff: rrpDiff as string })}
                        </li>
                        {r.neededVsRrpPct !== null && (
                          <li>
                            {Math.round(r.neededVsRrpPct) > 0
                              ? t("ai.neededAbove", { p: Math.round(r.neededVsRrpPct) })
                              : t("ai.neededWithin")}
                          </li>
                        )}
                        <li>
                          {r.supplyVsMarketPct === null
                            ? t("ai.noSupply")
                            : (() => {
                                const p = Math.round(r.supplyVsMarketPct);
                                return p === 0 ? t("ai.supplySame") : t(p > 0 ? "ai.supplyMore" : "ai.supplyLess", { p: Math.abs(p) });
                              })()}
                        </li>
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* One card per product */}
          {shown.length === 0 && <p className="card p-7 text-center text-muted">{t("adv.noneInFilter")}</p>}
          <div className="flex flex-col gap-[18px]">
            {shown.map((c) => {
              const pr = prioOf(c);
              const n = numbersFor(c, target, step, pTarget);
              const ai = aiById.get(c.productId);
              const weekly = weeklyOf(c.productId);
              const margin = c.marginPct as number;
              const aiShown = result?.ok && ai;
              return (
                <article
                  key={c.productId}
                  className={`card border-l-4 p-5 max-[760px]:p-[15px] ${pr ? PRIO_BORDER[pr] : "border-l-line-strong"} ${stale ? "opacity-70" : ""}`}
                  aria-labelledby={`adv-${c.productId}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <span className="flex items-center gap-2.5 text-[17px] font-semibold">
                      <ProductIcon productId={c.productId} size={36} />
                      <span id={`adv-${c.productId}`}>
                        {c.name}
                        <span className="block text-[12.5px] font-normal text-muted">{t(`cat.${categoryOf(c.productId)}` as "cat.rice")}</span>
                      </span>
                    </span>
                    <PriorityPill priority={pr} target={target} warn={warn} />
                  </div>

                  <dl className="mt-3 grid grid-cols-4 gap-2.5 max-[420px]:grid-cols-2 max-[760px]:grid-cols-2">
                    {(
                      [
                        [t("ai.price"), rm(c.sellingPrice)],
                        [t("ai.cost"), rm(c.costPerItem)],
                        [t("ai.profit"), rm(c.grossProfit)],
                        [t("ai.margin"), <MarginPill key="m" value={c.marginPct} target={target} />],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label} className="rounded-lg bg-cream px-3 py-2">
                        <dt className="text-[12.5px] text-muted">{label}</dt>
                        <dd className="text-base font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-3 grid grid-cols-2 gap-5 max-[900px]:grid-cols-1">
                    <div className="flex flex-col gap-3">
                      <section>
                        <h3 className="text-[13px] font-semibold text-muted">{t("adv.reason")}</h3>
                        <p className="mt-0.5">
                          {n.top
                            ? n.below
                              ? t("adv.reasonBelow", {
                                  ingredient: n.top.name,
                                  share: n.topShare.toFixed(0),
                                  cost: rm(n.top.perItem),
                                  margin: margin.toFixed(1),
                                  gap: (target - margin).toFixed(1),
                                  target,
                                })
                              : t("adv.reasonGood", { margin: margin.toFixed(1), target, ingredient: n.top.name, share: n.topShare.toFixed(0) })
                            : t("adv.reasonPlain", { margin: margin.toFixed(1), target })}
                        </p>
                        {aiShown ? (
                          ai.reasons.length > 0 && (
                            <div className="mt-1.5 rounded-md bg-cream px-3 py-2 text-sm">
                              <p className="text-xs font-semibold text-muted">{t("adv.aiTag")}</p>
                              <ul className="ml-5 mt-0.5 list-disc leading-relaxed">
                                {ai.reasons.map((r, j) => (
                                  <li key={j}>{r}</li>
                                ))}
                              </ul>
                            </div>
                          )
                        ) : (
                          pr !== "good" && !loading && <p className="mt-1 text-xs text-muted">{t("adv.aiPending")}</p>
                        )}
                      </section>

                      <section>
                        <h3 className="text-[13px] font-semibold text-muted">{t("adv.suggest")}</h3>
                        <p className="mt-0.5">
                          {n.rise > 0
                            ? t("adv.priceUp", {
                                from: rm(c.sellingPrice),
                                to: rm(n.sp),
                                diff: rm(n.rise),
                                pct: n.risePct.toFixed(0),
                                margin: n.cmpPrice.margin === null ? "—" : n.cmpPrice.margin.toFixed(1),
                              })
                            : t("adv.priceKeep", { price: rm(c.sellingPrice) })}
                        </p>
                        {n.rise > 0 && n.risePct > 15 && <p className="mt-0.5 text-xs text-loss">{t("ai.large")}</p>}
                        {weekly !== undefined && n.rise > 0 && (
                          <p className="mt-0.5 text-xs text-muted">
                            {t("wk.effect", { delta: signedRm0(monthlyGross(n.rise, weekly)), n: weekly })}
                          </p>
                        )}
                        {n.rise > 0 && (
                          <p className="mt-1.5">
                            <ApplyButton label={t("ai.apply")} price={n.sp} onApply={(price) => applyPrice(c.productId, price)} />
                          </p>
                        )}
                      </section>

                      <section>
                        <h3 className="text-[13px] font-semibold text-muted">{t("adv.saving")}</h3>
                        <p className="mt-0.5">
                          {n.top ? t("adv.save1", { ingredient: n.top.name, amount: rm(n.saving) }) : t("adv.noSaving")}
                        </p>
                        {weekly !== undefined && n.top && (
                          <p className="mt-0.5 text-xs text-muted">
                            {t("wk.effect", { delta: signedRm0(monthlyGross(n.saving, weekly)), n: weekly })}
                          </p>
                        )}
                      </section>

                      <section>
                        <h3 className="text-[13px] font-semibold text-muted">{t("adv.improve")}</h3>
                        <p className="mt-0.5">
                          {!n.top
                            ? t("adv.improveNone", { from: margin.toFixed(1) })
                            : t(n.below ? "adv.improveUp" : "adv.improveGood", {
                                ingredient: n.top.name,
                                from: margin.toFixed(1),
                                to: n.both.margin === null ? "—" : n.both.margin.toFixed(1),
                              })}
                        </p>
                      </section>
                    </div>

                    <section>
                      <h3 className="text-[13px] font-semibold text-muted">{t("adv.compare")}</h3>
                      <div className="mt-1 overflow-x-auto">
                        <table className="ledger">
                          <thead>
                            <tr>
                              <th scope="col"><span className="sr-only">{t("adv.compare")}</span></th>
                              <th scope="col" className="num">{t("adv.cur")}</th>
                              <th scope="col" className="num">{t("adv.cmpPrice")}</th>
                              <th scope="col" className="num">{t("adv.cmpBoth")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(
                              [
                                ["adv.rowPrice", "price", rm],
                                ["adv.rowCost", "cost", rm],
                                ["adv.rowProfit", "profit", rm],
                                ["adv.rowMargin", "margin", (v: number | null) => pct(v)],
                              ] as const
                            ).map(([label, key, fmt]) => {
                              const hl = key === "margin";
                              const cell = (m: Money) => (fmt as (v: never) => string)(m[key] as never);
                              return (
                                <tr key={key}>
                                  <th scope="row" className="!border-b-line !p-2 text-left text-sm font-normal text-muted">{t(label)}</th>
                                  <td className="num !p-2 text-sm">{cell(n.cur)}</td>
                                  <td className={`num !p-2 text-sm ${hl ? "bg-gain-soft font-semibold" : ""}`}>{cell(n.cmpPrice)}</td>
                                  <td className={`num !p-2 text-sm ${hl ? "bg-gain-soft font-semibold" : ""}`}>{cell(n.both)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>

                  <p className="mt-3.5 rounded-lg bg-crust-soft px-3.5 py-2.5 text-[14.5px]">
                    <b className="text-accent">{t("adv.next")}:</b>{" "}
                    {aiShown && ai.advice
                      ? ai.advice
                      : !n.top
                        ? t("adv.nextPlain")
                        : !n.below
                          ? t("adv.nextGood", { ingredient: n.top.name })
                          : n.risePct > 15
                            ? t("adv.nextBig", { pct: n.risePct.toFixed(0), ingredient: n.top.name })
                            : pr === "medium"
                              ? t("adv.nextMed", { diff: rm(n.rise), ingredient: n.top.name })
                              : t("adv.nextHigh", { price: rm(n.sp), ingredient: n.top.name })}
                  </p>
                </article>
              );
            })}
          </div>

          <ApplyStatus message={applied} />

          {result?.ok && (
            <footer className="border-t border-line pt-3 text-xs text-muted">
              <p>
                {t("ai.writtenBy")} <span title={result.model}>{result.modelName || result.provider}</span>. {t("ai.figures")}.
              </p>
              <p>
                {t("ai.target")} {result.targetMarginPct}% · {t("ai.rounded", { step: step.toFixed(2) })}.
              </p>
            </footer>
          )}
        </>
      )}
      {dialog}
    </div>
  );
}
