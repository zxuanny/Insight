"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  indexIngredients,
  isFranchise,
  isValidTarget,
  marginSummary,
  priorityOf,
  raiseCheck,
  type Priority,
  type ProductCosting,
  type RaiseCheck,
} from "@/lib/costing/calc";
import { HqNote, VERDICT_TONE } from "../ui/BusinessType";
import AdviceCard from "./AdviceCard";
import { useIsPhone } from "../ui/useIsPhone";
import { pricingTarget, roundingStep, warnPoints } from "@/lib/costing/settings";
import { useI18n, type Translate } from "@/lib/i18n/I18nProvider";
import {
  buildAnalyzeRequest,
  type AnalyzeErrorCode,
  type AnalyzeResponse,
  type AnalyzedProduct,
} from "@/lib/costing/analysis";
import type { CostingState, MarketRef } from "@/lib/costing/types";
import { pct, rm, signedPctText } from "./format";
import { ApplyStatus, useConfirmApply } from "./useConfirmApply";

const PRIO_ORDER: Record<Priority, number> = { high: 0, medium: 1, good: 2 };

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
  // Show every priority, or only High / Medium / Good. null = nothing picked
  // yet: phones then show High and Medium only, wider screens show everything.
  const [picked, setPicked] = useState<"all" | Priority | null>(null);
  const phone = useIsPhone();
  // Progress step while analysing: 0 checking, 1 writing, 2 still writing.
  const [phase, setPhase] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [result, setResult] = useState<LocalResponse | null>(null);
  // Prices applied since the advice on screen was written.
  const [stale, setStale] = useState(false);
  const { message: applied, run: confirmApply, dialog } = useConfirmApply();

  useEffect(
    () => () =>
      timers.current.forEach((x) => {
        clearTimeout(x);
        clearInterval(x);
      }),
    [],
  );

  const step = roundingStep(state);
  const pTarget = pricingTarget(state, target);
  const validTarget = isValidTarget(target);
  // Only fully costed products are analysed, like the average/highest/lowest.
  const { counted: priced, notCounted } = marginSummary(costings);
  const canRun = validTarget && priced.length > 0;
  const belowCount = priced.filter((c) => c.marginPct !== null && c.marginPct < target).length;

  async function analyze() {
    if (!canRun || loading) return;
    setLoading(true);
    setPhase(0);
    setElapsed(0);
    // Honest, time-based steps: the request itself has no progress events.
    const tick = setInterval(() => setElapsed((s) => s + 1), 1000);
    timers.current = [setTimeout(() => setPhase(1), 2500), setTimeout(() => setPhase(2), 14000), tick];
    setResult(null);
    setStale(false);
    try {
      const body = buildAnalyzeRequest(state, priced, markets, language, target, step, pTarget);
      setResult(await requestAnalysis(body, t));
    } catch {
      setResult({ ok: false, error: "bad_request", message: t("ai.msgPrepare"), local: true });
    } finally {
      timers.current.forEach((x) => {
        clearTimeout(x);
        clearInterval(x);
      });
      setLoading(false);
    }
  }

  /** "Apply": confirm → save → success message, same flow as What-if "Use this price". */
  async function applyPrice(productId: string | undefined, price: number) {
    const product = state.products.find((p) => p.id === productId);
    if (!product || !Number.isFinite(price) || !(price > 0) || hqPriced(product.id)) return;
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
  // "urgent" = High and Medium, the phone's starting view. Priorities need a
  // valid target, so without one everything is listed.
  const prioFilter: "all" | "urgent" | Priority = picked ?? (phone && validTarget ? "urgent" : "all");
  const matches = (c: ProductCosting) => {
    if (prioFilter === "all") return true;
    const pr = prioOf(c);
    return prioFilter === "urgent" ? pr === "high" || pr === "medium" : pr === prioFilter;
  };
  const shown = ordered.filter(matches);
  const shownChecks = checks.filter((r) => matches(costById.get(r.productId) as ProductCosting));
  const aiById = new Map<string, AnalyzedProduct>(
    result?.ok ? result.products.flatMap((p) => (p.id ? [[p.id, p] as [string, AnalyzedProduct]] : [])) : [],
  );
  const hqPriced = (id: string) => {
    const rrp = state.products.find((p) => p.id === id)?.hqRecommendedPrice;
    return franchise && typeof rrp === "number" && rrp > 0;
  };
  const weeklyOf = (id: string) => state.products.find((p) => p.id === id)?.weeklySales;
  const categoryOf = (id: string) => state.products.find((p) => p.id === id)?.category ?? "other";

  return (
    <div className="flex flex-col gap-[18px]" lang={language}>
      {/* What the AI does and does not do, plus the run button */}
      <div className="card p-5 max-[760px]:p-[15px]">
        <p className="notice notice-info !mb-0">{t("ai.intro")}</p>
        <p role="note" className="mt-2 text-xs text-muted">{t("ai.disclaimer")}</p>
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
          <div role="status" className="mt-3 flex items-start gap-2.5 text-sm">
            <span aria-hidden="true" className="mt-0.5 inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-crust" />
            <span>
              <span className="block font-medium">{t("ai.analysing", { s: Math.round(CLIENT_TIMEOUT_MS / 1000) })}</span>
              <span className="block text-muted">
                {progressText} · {t("ai.elapsed", { n: elapsed })}
              </span>
            </span>
          </div>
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
                <button key={k} type="button" className="tab" aria-pressed={prioFilter === k} onClick={() => setPicked(k)}>
                  {t(k === "all" ? "prio.all" : (`prio.${k}` as "prio.high"))} ({k === "all" ? priced.length : prioCounts[k]})
                </button>
              ))}
            </div>
          )}

          {/* Phone: say what is hidden and offer the rest. */}
          {prioFilter === "urgent" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted" role="status">
                {shown.length === 0 ? t("adv.noneUrgent") : t("adv.urgentNote", { n: shown.length, total: priced.length })}
              </p>
              <button type="button" className="btn btn-sm" onClick={() => setPicked("all")}>
                {t("adv.showAll", { n: priced.length })}
              </button>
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
          {shown.length === 0 && prioFilter !== "urgent" && <p className="card p-7 text-center text-muted">{t("adv.noneInFilter")}</p>}
          <div className="flex flex-col gap-[18px] max-[760px]:gap-2.5">
            {shown.map((c) => (
              <AdviceCard
                key={c.productId}
                c={c}
                priority={prioOf(c)}
                target={target}
                warn={warn}
                step={step}
                pricingTargetPct={pTarget}
                category={categoryOf(c.productId)}
                weekly={weeklyOf(c.productId)}
                ai={aiById.get(c.productId)}
                aiShown={!!(result?.ok && aiById.get(c.productId))}
                loading={loading}
                stale={stale}
                collapsible={phone}
                belowCount={belowCount}
                hqPriced={hqPriced(c.productId)}
                onApply={(price) => applyPrice(c.productId, price)}
              />
            ))}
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
