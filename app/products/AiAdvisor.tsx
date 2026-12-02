"use client";

import { useEffect, useRef, useState } from "react";
import {
  indexIngredients,
  isFranchise,
  isValidTarget,
  lowestMargins,
  marginPct,
  marginSummary,
  priceForTargetMargin,
  monthlyGross,
  pricingOptionsFor,
  priorityOf,
  type Priority,
  raiseCheck,
  type PricingOptions,
  type ProductCosting,
  type RaiseCheck,
} from "@/lib/costing/calc";
import { useI18n, type Translate } from "@/lib/i18n/I18nProvider";
import { HqNote, VERDICT_TONE } from "../ui/BusinessType";
import MarginPill from "../ui/MarginPill";
import PriorityPill from "../ui/PriorityPill";
import Link from "next/link";
import { roundingStep, warnPoints } from "@/lib/costing/settings";
import {
  buildAnalyzeRequest,
  type AnalyzeErrorCode,
  type AnalyzeResponse,
} from "@/lib/costing/analysis";
import type { CostingState, MarketRef } from "@/lib/costing/types";
import { pct, rm, signedPctText, signedRm0 } from "./format";
import { ApplyStatus, useConfirmApply } from "./useConfirmApply";

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

/** The price / cost / combined options for one below-target product, all
 *  calculated in code (calc.pricingOptions). The option code thinks is most
 *  realistic gets a small tag. */
function OptionsList({
  o,
  target,
  onApplyPrice,
  weekly,
  sellingPrice,
}: {
  o: PricingOptions;
  target: number;
  sellingPrice: number;
  /** The owner's weekly sales estimate for this product, if given. */
  weekly?: number;
  /** Small screens only: the Suggested price column (with its own Apply) is hidden there. */
  onApplyPrice?: (price: number) => void;
}) {
  const { t } = useI18n();
  // Monthly effect of an option at the owner's own sales estimate.
  const monthly = (perItemGain: number) =>
    weekly === undefined ? null : (
      <span className="mt-0.5 block text-muted">
        {t("wk.effect", { delta: signedRm0(monthlyGross(perItemGain, weekly)), n: weekly })}
      </span>
    );
  const best = (k: PricingOptions["recommended"]) =>
    o.recommended === k ? <span className="chip chip-weekly ml-1.5 align-baseline">{t("ai.mostRealistic")}</span> : null;
  return (
    <div className="mt-2 rounded-md border border-line bg-cream/60 px-3 py-2 text-xs">
      <p className="font-semibold text-muted">{t("ai.toReach", { target })}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {o.price && (
          <li>
            <span className="font-semibold">{t("ai.optPrice")}:</span> {t("ai.raiseTo")} {rm(o.price.newPrice)} (
            {signed(o.price.increasePct)}), {t("ai.reaches")} {pct(o.price.marginPctAfter)}
            {o.price.large && <span className="tag tag-loss ml-1.5 whitespace-normal">{t("ai.large")}</span>}
            {best("price")}
            {monthly(o.price.newPrice - sellingPrice)}
            {onApplyPrice && (
              <span className="mt-1 block sm:hidden">
                <ApplyButton label={t("ai.apply")} price={o.price.newPrice} onApply={onApplyPrice} />
              </span>
            )}
          </li>
        )}
        {o.cost && (
          <li>
            <span className="font-semibold">{t("ai.optCost")}:</span>{" "}
            {o.cost.possible ? (
              <>
                {t("ai.cutCost", { name: o.cost.ingredient, p: o.cost.cutPct })} ({t("ai.saves")} {rm(o.cost.savingPerItem)} {t("ai.perItem")}),{" "}
                {t("ai.reaches")} {pct(o.cost.marginPctAfter)}
              </>
            ) : (
              <span className="text-muted">{t("ai.notPossible", { name: o.cost.ingredient })}</span>
            )}
            {best("cost")}
            {o.cost.possible && monthly(o.cost.savingPerItem)}
          </li>
        )}
        {o.combined && (
          <li>
            <span className="font-semibold">{t("ai.optBoth")}:</span>{" "}
            {o.combined.possible ? (
              <>
                {t("ai.raiseTo")} {rm(o.combined.newPrice)} ({signed(o.combined.increasePct)}) {t("ai.and")}{" "}
                {t("ai.cutCost", { name: o.combined.ingredient, p: o.combined.cutPct })}, {t("ai.reaches")} {pct(o.combined.marginPctAfter)}
              </>
            ) : (
              <span className="text-muted">{t("ai.notPossible", { name: o.combined.ingredient })}</span>
            )}
            {best("combined")}
            {o.combined.possible && monthly(o.combined.newPrice - sellingPrice + o.combined.savingPerItem)}
          </li>
        )}
      </ul>
    </div>
  );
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
      const body = buildAnalyzeRequest(state, priced, markets, language, target, step);
      setResult(await requestAnalysis(body, t));
    } catch {
      setResult({ ok: false, error: "bad_request", message: t("ai.msgPrepare"), local: true });
    } finally {
      timers.current.forEach(clearTimeout);
      setLoading(false);
    }
  }

  /** "Apply": same confirm → save → success flow as What-if "Use this price",
   *  in the language chosen on this tab. */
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
  // Same 3 products the advice route picks (lowest margin first). A priority
  // filter lists every product with that priority instead.
  const weakest =
    prioFilter === "all"
      ? lowestMargins(priced, 3)
      : lowestMargins(priced.filter((c) => prioOf(c) === prioFilter), priced.length);
  const shownChecks = checks.filter(
    (r) => prioFilter === "all" || prioOf(costById.get(r.productId) as ProductCosting) === prioFilter,
  );
  const weeklyOf = (id: string | undefined) => state.products.find((p) => p.id === id)?.weeklySales;
  const currentPrice = (id: string | undefined) => state.products.find((p) => p.id === id)?.sellingPrice;

  return (
    <div className="flex flex-col gap-5" lang={language}>
      <div className="card p-5">
        <p className="max-w-2xl text-sm text-muted">{t("ai.intro")}</p>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <p className="pb-2 text-sm text-muted">
            {t("ai.targetNow", { target })}{" "}
            <Link href="/settings" className="text-action">
              {t("pc.changeInSettings")}
            </Link>
          </p>
          <button
            type="button"
            onClick={analyze}
            disabled={loading || !canRun}
            aria-busy={loading}
            className="btn btn-primary"
          >
            {loading ? progressText : t("ai.run")}
          </button>
        </div>
        {loading && (
          <p role="status" className="mt-3 text-sm text-muted">
            {progressText}
          </p>
        )}
        {priced.length === 0 && <p className="mt-3 text-sm text-muted">{t("ai.needProduct")}</p>}
        {notCounted > 0 && <p className="mt-3 text-sm text-muted">{t(notCounted === 1 ? "ai.notCounted.one" : "ai.notCounted.other", { n: notCounted })}</p>}
        {franchise && (
          <div className="mt-3">
            <HqNote />
          </div>
        )}
      </div>

      {shownChecks.length > 0 && (
        <section className="card p-4 sm:p-5" aria-labelledby="raise-heading">
          <h3 id="raise-heading" className="label">
            {t("ai.raiseTitle")}
          </h3>
          <p className="mt-1 text-sm text-muted">{t("ai.raiseNote")}</p>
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
                    <span className={`chip px-2 py-0.5 text-xs font-semibold ${VERDICT_TONE[r.verdict]}`}>
                      {t(`verdict.${r.verdict}` as "verdict.no_change")}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-0.5 text-xs text-muted">
                    <li>{t("ai.marginVsTarget", { margin: pct(r.marginPct), target: r.targetPct })}</li>
                    <li>{r.priceNeeded === null ? t("ai.atTargetNow") : t("ai.needed", { price: rm(r.priceNeeded) })}</li>
                    <li>
                      {r.hqRecommendedPrice === null
                        ? t("ai.noRrp")
                        : t("ai.rrpLine", { sell: rm(r.sellingPrice), rrp: rm(r.hqRecommendedPrice), diff: rrpDiff as string })}
                    </li>
                    {r.neededVsRrpPct !== null && <li>{Math.round(r.neededVsRrpPct) > 0 ? t("ai.neededAbove", { p: Math.round(r.neededVsRrpPct) }) : t("ai.neededWithin")}</li>}
                    <li>{r.supplyVsMarketPct === null ? t("ai.noSupply") : (() => {
                          const p = Math.round(r.supplyVsMarketPct);
                          return p === 0 ? t("ai.supplySame") : t(p > 0 ? "ai.supplyMore" : "ai.supplyLess", { p: Math.abs(p) });
                        })()}</li>
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {priced.length > 0 && (
        <section className="card overflow-x-auto" aria-labelledby="figures-heading" lang={language}>
          <div className="px-4 pt-4 sm:px-5">
            <h3 id="figures-heading" className="label">{t("ai.figures")}</h3>
            <p className="mt-1 text-sm text-muted">{t("ai.figuresNote")}</p>
            {validTarget && (
              <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={t("prio.label")}>
                {(["all", "high", "medium", "good"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={prioFilter === k}
                    onClick={() => setPrioFilter(k)}
                    className={`btn btn-sm rounded-full ${prioFilter === k ? "btn-pressed" : ""}`}
                  >
                    {t(k === "all" ? "prio.all" : (`prio.${k}` as "prio.high"))}
                    {k !== "all" && ` (${prioCounts[k]})`}
                  </button>
                ))}
              </div>
            )}
            {weakest.length === 0 && <p className="mt-3 text-sm text-muted">{t("prio.none")}</p>}
          </div>
          <table className="ledger mt-2 md:min-w-[720px]">
            <thead>
              <tr>
                <th scope="col">{t("ai.product")}</th>
                <th scope="col" className="num hidden md:table-cell">{t("ai.price")}</th>
                <th scope="col" className="num hidden md:table-cell">{t("ai.cost")}</th>
                <th scope="col" className="num hidden md:table-cell">{t("ai.profit")}</th>
                <th scope="col" className="num">{t("ai.margin")}</th>
                <th scope="col" className="num hidden sm:table-cell">
                  {t("ai.suggested")}
                  {validTarget && <span className="font-normal"> ({target}%)</span>}
                </th>
              </tr>
            </thead>
            <tbody>
              {weakest.map((c, i) => {
                const atTarget = validTarget && (c.marginPct as number) >= target;
                const suggested = validTarget && !atTarget ? priceForTargetMargin(c.costPerItem, target, step) : null;
                const options = validTarget ? pricingOptionsFor(c, target, step) : null;
                return (
                  <tr key={c.productId}>
                    <td>
                      <span className="font-medium">
                        {i + 1}. {c.name}
                      </span>{" "}
                      <span className="align-middle">
                        <PriorityPill priority={prioOf(c)} target={target} warn={warn} />
                      </span>
                      {/* Small screens: the three money columns fold in here. */}
                      <span className="mt-0.5 block text-xs text-muted md:hidden">
                        {t("ai.sellsShort")} {rm(c.sellingPrice)} · {t("ai.costShort")} {rm(c.costPerItem)} ·{" "}
                        <span className={c.grossProfit < 0 ? "text-loss" : ""}>
                          {Math.round(c.grossProfit * 100) < 0 ? t("ai.lossShort") : t("ai.profitShort")} {rm(Math.abs(c.grossProfit))}
                        </span>
                      </span>
                      {/* Very small screens: the suggested price folds in too
                          (not needed when the options list below shows it). */}
                      {validTarget && !options && (
                        <span className="mt-0.5 block text-xs sm:hidden">
                          {atTarget || suggested === null ? (
                            <span className="text-muted">{t("ai.atTargetShort")}</span>
                          ) : (
                            <>
                              {t("ai.suggested")} ({target}%){" "}
                              <span className="font-semibold">{rm(suggested)}</span>
                              <span className="text-muted">
                                , {t("ai.reaches")} {pct(marginPct(suggested, c.costPerItem))}
                              </span>
                            </>
                          )}
                        </span>
                      )}
                      {options && (
                        <OptionsList
                          o={options}
                          target={target}
                          sellingPrice={c.sellingPrice}
                          weekly={weeklyOf(c.productId)}
                          onApplyPrice={(price) => applyPrice(c.productId, price)}
                        />
                      )}
                    </td>
                    <td className="num hidden md:table-cell">{rm(c.sellingPrice)}</td>
                    <td className="num hidden md:table-cell">{rm(c.costPerItem)}</td>
                    <td className={`num hidden md:table-cell ${c.grossProfit < 0 ? "text-loss" : ""}`}>
                      {Math.round(c.grossProfit * 100) < 0 ? `${t("ai.lossLabel")} ${rm(-c.grossProfit)}` : rm(c.grossProfit)}
                    </td>
                    <td className="num">
                      <MarginPill value={c.marginPct} target={target} belowText={t("margin.belowSr", { target })} />
                    </td>
                    <td className="num hidden sm:table-cell">
                      {!validTarget ? (
                        "—"
                      ) : atTarget || suggested === null ? (
                        <span className="text-muted">{t("ai.atTargetShort")}</span>
                      ) : (
                        <>
                          <span className="font-semibold">{rm(suggested)}</span>
                          <span className="block text-xs text-muted">
                            {t("ai.reaches")} {pct(marginPct(suggested, c.costPerItem))}
                          </span>
                          {options?.price?.large && <span className="block text-xs text-loss">{t("ai.large")}</span>}
                          {weeklyOf(c.productId) !== undefined && (
                            <span className="ml-auto mt-0.5 block max-w-[13rem] whitespace-normal text-xs text-muted">
                              {t("wk.effect", {
                                delta: signedRm0(monthlyGross(suggested - c.sellingPrice, weeklyOf(c.productId) as number)),
                                n: weeklyOf(c.productId) as number,
                              })}
                            </span>
                          )}
                          <span className="mt-1.5 block">
                            <ApplyButton
                              label={t("ai.apply")}
                              price={suggested}
                              onApply={(price) => applyPrice(c.productId, price)}
                            />
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <ApplyStatus message={applied} />

      {result && !result.ok && (
        <div
          role="alert"
          className={`rounded-lg border px-4 py-3 text-sm ${
            result.error === "missing_key" ? "border-butter bg-butter-soft" : "border-loss/30 bg-loss-soft"
          }`}
        >
          <p className={`font-semibold ${result.error === "missing_key" ? "" : "text-loss"}`}>
            {t(`ai.err.${result.error}` as "ai.err.timeout")}
          </p>
          <p className="mt-1 text-muted">
            {language === "en" || "local" in result ? `${result.message} ` : ""}{t("ai.stillCorrect")}
          </p>
          {result.error === "missing_key" && !!result.missing?.length && (
            <p className="mt-2 text-xs text-muted">
              {t("ai.addKeys")}{" "}
              {result.missing.map((name, i) => (
                <span key={name}>
                  {i > 0 && ", "}
                  <code className="rounded bg-surface px-1 text-ink">{name}</code>
                </span>
              ))}
            </p>
          )}
          <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn mt-3">
            {loading ? progressText : t("ai.tryAgain")}
          </button>
        </div>
      )}

      {result?.ok && wrongLang && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm">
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm">
          <p>{t("ai.staleMsg")}</p>
          <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn btn-sm">
            {loading ? progressText : t("ai.runAgain")}
          </button>
        </div>
      )}

      {result?.ok && (
        <article
          className={`card max-w-3xl p-6 transition-opacity sm:p-8 ${stale ? "opacity-60" : ""}`}
          lang={result.language === "ms" ? "ms" : "en"}
          aria-labelledby="advice-heading"
          aria-describedby={stale ? "advice-outdated" : undefined}
        >
          <h3 id="advice-heading" className="label">
            {t("ai.note")}
            {stale && (
              <span id="advice-outdated" className="chip chip-weekly ml-2 align-middle normal-case tracking-normal">
                {t("ai.outdated")}
              </span>
            )}
          </h3>

          {result.summary && <p className="mt-3 text-[1.0625rem] leading-relaxed">{result.summary}</p>}

          <h4 className="mt-7 text-sm font-semibold text-muted">{t("ai.weakest")}</h4>
          <ol className="mt-3 flex flex-col gap-4">
            {result.products.map((p, i) => {
              const low = p.marginPct !== null && p.marginPct < result.targetMarginPct;
              return (
                <li key={p.name} className="rounded-lg border border-line p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold">
                        {i + 1}. {p.name}
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {t("ai.price")} {rm(p.sellingPrice)} · {t("ai.cost")} {rm(p.costPerItem)} · {t("ai.margin")}{" "}
                        <span className={low ? "font-semibold text-loss" : "font-semibold text-ink"}>{pct(p.marginPct)}</span>
                      </p>
                    </div>
                    {/* The figure to act on */}
                    <div className="rounded-lg bg-butter-soft px-4 py-2.5 text-right">
                      {p.alreadyAtTarget || p.suggestedPrice === null ? (
                        <p className="max-w-[14rem] text-sm">{t("ai.atTarget")}</p>
                      ) : (
                        <>
                          <p className="text-xs font-medium text-muted">{t("ai.suggested")}</p>
                          <p className="text-2xl font-semibold leading-tight">{rm(p.suggestedPrice)}</p>
                          <p className="text-xs text-muted">
                            {t("ai.now")} {rm(p.sellingPrice)} · {t("ai.reaches")}{" "}
                            <span className="font-semibold text-gain">{pct(p.marginAtSuggestedPct)}</span>
                          </p>
                          {weeklyOf(p.id) !== undefined && (
                            <p className="text-xs text-muted">
                              {t("wk.effect", {
                                delta: signedRm0(monthlyGross(p.suggestedPrice - p.sellingPrice, weeklyOf(p.id) as number)),
                                n: weeklyOf(p.id) as number,
                              })}
                            </p>
                          )}
                          {p.id && currentPrice(p.id) !== undefined && (
                            <p className="mt-1.5">
                              {currentPrice(p.id) === p.suggestedPrice ? (
                                <span className="text-xs font-semibold text-gain-strong">{t("ai.applied")}</span>
                              ) : (
                                <ApplyButton
                                  label={t("ai.apply")}
                                  price={p.suggestedPrice}
                                  onApply={(price) => applyPrice(p.id, price)}
                                />
                              )}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {p.reasons.length > 0 && (
                    <>
                      <p className="mt-4 text-xs font-semibold text-muted">{t("ai.reasons")}</p>
                      <ul className="ml-5 mt-1 list-disc text-sm leading-relaxed">
                        {p.reasons.map((r, j) => <li key={j}>{r}</li>)}
                      </ul>
                    </>
                  )}
                  {p.advice && (
                    <>
                      <p className="mt-3 text-xs font-semibold text-muted">{t("ai.advice")}</p>
                      <p className="mt-1 text-sm leading-relaxed">{p.advice}</p>
                    </>
                  )}
                </li>
              );
            })}
          </ol>

          <footer className="mt-6 border-t border-line pt-3 text-xs text-muted">
            <p>
              {t("ai.writtenBy")} <span title={result.model}>{result.modelName || result.provider}</span>. {t("ai.figures")}.
            </p>
            <p>
              {t("ai.target")} {result.targetMarginPct}% · {t("ai.rounded", { step: step.toFixed(2) })}.
            </p>
          </footer>
        </article>
      )}
      {dialog}
    </div>
  );
}
