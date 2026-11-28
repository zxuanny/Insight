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
  pricingOptionsFor,
  raiseCheck,
  type PricingOptions,
  type ProductCosting,
  type RaiseCheck,
} from "@/lib/costing/calc";
import { HqNote, VERDICT_LABEL, VERDICT_TONE } from "../ui/BusinessType";
import MarginPill from "../ui/MarginPill";
import TargetSetting from "./TargetSetting";
import {
  buildAnalyzeRequest,
  type AnalyzeErrorCode,
  type AnalyzeResponse,
  type Language,
} from "@/lib/costing/analysis";
import type { CostingState, MarketRef } from "@/lib/costing/types";
import { pct, rm, signedPctText } from "./format";
import { ApplyStatus, useConfirmApply } from "./useConfirmApply";

const T = {
  en: {
    note: "Advice",
    weakest: "Your 3 lowest margins",
    margin: "Margin",
    cost: "Cost per item",
    price: "Selling price",
    now: "now",
    suggested: "Suggested price",
    atTarget: "Already at or above the target margin.",
    reasons: "Why the margin is low",
    advice: "What to do",
    reaches: "margin becomes",
    writtenBy: "Written by",
    figures: "Figures worked out by LakuLaba",
    apply: "Apply",
    target: "Target margin",
    rounded: "Suggested prices rounded up to the next RM 0.10",
    product: "Product",
    profit: "Profit per item",
    atTargetShort: "At target",
    toReach: (t: number) => `Options to reach ${t}%`,
    optPrice: "Price",
    optCost: "Cost",
    optBoth: "Both",
    raiseTo: "raise to",
    cutCost: (name: string, p: number) => `cut the cost of ${name} by ${p}%`,
    notPossible: (name: string) => `not possible by cutting ${name} alone`,
    and: "and",
    large: "Large increase - customers may notice",
    mostRealistic: "Most realistic",
    saves: "saves",
    perItem: "per item",
    figuresNote: "Calculated in code from your saved prices. The advice below explains these figures; it never changes them.",
    sellsShort: "Sells",
    costShort: "cost",
    profitShort: "profit",
    lossShort: "loss",
    lossLabel: "Loss",
    intro:
      "LakuLaba works out the costs, margins and suggested prices. The AI only writes the explanation. Only product names, prices and costs are sent. The API key stays on the server.",
    language: "Language",
    targetLabel: "Healthy margin target (%)",
    run: "Run AI analysis",
    runAgain: "Run again",
    tryAgain: "Try again",
    progress: (n: number) => [
      `Checking your ${n} product${n === 1 ? "" : "s"}...`,
      "Writing advice...",
      "Still writing, almost done...",
    ],
    needProduct: "Add a product with a selling price and a complete recipe first.",
    notCounted: (n: number) => `${n} product${n === 1 ? "" : "s"} not counted (recipe or price missing).`,
    stillCorrect: "The costs, margins and suggested prices above are worked out in code and still correct.",
    addKeys: "Add these to .env.local on the server, then restart it:",
    errors: {
      missing_key: "AI analysis is not set up yet.",
      bad_request: "Your data could not be sent for analysis.",
      timeout: "The AI took too long to answer (over 30 seconds).",
      rate_limit: "The AI is busy or its daily quota is used up.",
      network: "Could not reach the AI service.",
      bad_response: "The AI sent an answer we could not read.",
      provider_error: "The AI service returned an error.",
    } satisfies Record<AnalyzeErrorCode, string>,
    outdated: "Outdated",
    staleMsg: "You changed a price after this advice was written, so some of its figures are out of date.",
    applied: "Applied",
    confirmTitle: (name: string, from: string, to: string) => `Change the selling price of ${name} from ${from} to ${to}?`,
    confirmBody: "Margins are re-worked everywhere. You can change it back on the Products tab.",
    confirmYes: "Change price",
    confirmNo: "Cancel",
    success: (name: string, price: string) => `${name} now sells at ${price}. Margins are updated everywhere.`,
    below: (t: number) => `, below ${t}%`,
    raiseTitle: "Can I raise my price?",
    raiseNote: "Worked out in code from your prices, HQ's recommended prices and HQ's supply costs.",
    marginVsTarget: (m: string, t: number) => `Margin ${m} · target ${t}%`,
    needed: (p: string) => `Price needed for the target: ${p}`,
    atTargetNow: "Already at the target margin",
    rrpLine: (sell: string, rrp: string, diff: string) => `You sell at ${sell}, HQ recommends ${rrp} (${diff})`,
    neededVsRrp: (p: number) =>
      p > 0 ? `The price needed is ${p}% above HQ's recommendation` : `The price needed is within HQ's recommendation`,
    noRrp: "No HQ recommended price entered",
    supplyLine: (p: number) =>
      p === 0 ? "HQ supplies cost about the market price" : `HQ supplies cost ${Math.abs(p)}% ${p > 0 ? "more" : "less"} than the market`,
    noSupply: "No HQ supply price to compare with the market",
    same: "same",
  },
  ms: {
    note: "Nasihat",
    weakest: "3 margin paling lemah",
    margin: "Margin",
    cost: "Kos seunit",
    price: "Harga jual",
    now: "kini",
    suggested: "Cadangan harga",
    atTarget: "Sudah mencapai atau melebihi sasaran margin.",
    reasons: "Kemungkinan sebab",
    advice: "Apa perlu dibuat",
    reaches: "margin menjadi",
    writtenBy: "Ditulis oleh",
    figures: "Angka dikira oleh LakuLaba",
    apply: "Guna harga ini",
    target: "Sasaran margin",
    rounded: "Cadangan harga dibundarkan ke RM 0.10 berikutnya",
    product: "Produk",
    profit: "Untung seunit",
    atTargetShort: "Capai sasaran",
    toReach: (t: number) => `Pilihan untuk capai ${t}%`,
    optPrice: "Harga",
    optCost: "Kos",
    optBoth: "Gabungan",
    raiseTo: "naikkan ke",
    cutCost: (name: string, p: number) => `kurangkan kos ${name} sebanyak ${p}%`,
    notPossible: (name: string) => `tidak cukup dengan mengurangkan ${name} sahaja`,
    and: "dan",
    large: "Kenaikan besar - pelanggan mungkin perasan",
    mostRealistic: "Paling realistik",
    saves: "jimat",
    perItem: "seunit",
    figuresNote: "Dikira oleh kod daripada harga yang anda simpan. Nasihat di bawah menerangkan angka ini; ia tidak mengubahnya.",
    sellsShort: "Jual",
    costShort: "kos",
    profitShort: "untung",
    lossShort: "rugi",
    lossLabel: "Rugi",
    intro:
      "LakuLaba mengira kos, margin dan cadangan harga. AI hanya menulis penerangan. Hanya nama produk, harga dan kos dihantar. Kunci API kekal di pelayan.",
    language: "Bahasa",
    targetLabel: "Sasaran margin sihat (%)",
    run: "Jalankan analisis AI",
    runAgain: "Jalankan semula",
    tryAgain: "Cuba lagi",
    progress: (n: number) => [`Menyemak ${n} produk anda...`, "Menulis nasihat...", "Masih menulis, hampir siap..."],
    needProduct: "Tambah produk yang ada harga jual dan resipi lengkap dahulu.",
    notCounted: (n: number) => `${n} produk tidak dikira (resipi atau harga tiada).`,
    stillCorrect: "Kos, margin dan cadangan harga di atas dikira oleh kod dan masih betul.",
    addKeys: "Tambah ini ke .env.local di pelayan, kemudian mulakan semula:",
    errors: {
      missing_key: "Analisis AI belum disediakan.",
      bad_request: "Data anda tidak dapat dihantar untuk analisis.",
      timeout: "AI mengambil masa terlalu lama (lebih 30 saat).",
      rate_limit: "AI sedang sibuk atau kuota hariannya sudah habis.",
      network: "Tidak dapat menghubungi perkhidmatan AI.",
      bad_response: "AI menghantar jawapan yang tidak dapat dibaca.",
      provider_error: "Perkhidmatan AI memulangkan ralat.",
    } satisfies Record<AnalyzeErrorCode, string>,
    outdated: "Lapuk",
    staleMsg: "Anda menukar harga selepas nasihat ini ditulis, jadi sebahagian angkanya sudah lapuk.",
    applied: "Sudah digunakan",
    confirmTitle: (name: string, from: string, to: string) => `Tukar harga jual ${name} daripada ${from} kepada ${to}?`,
    confirmBody: "Margin dikira semula di semua tempat. Anda boleh menukarnya semula di tab Products.",
    confirmYes: "Tukar harga",
    confirmNo: "Batal",
    success: (name: string, price: string) => `${name} kini dijual pada ${price}. Margin dikemas kini di semua tempat.`,
    below: (t: number) => `, bawah ${t}%`,
    raiseTitle: "Bolehkah saya naikkan harga?",
    raiseNote: "Dikira oleh kod daripada harga anda, harga cadangan HQ dan kos bekalan HQ.",
    marginVsTarget: (m: string, t: number) => `Margin ${m} · sasaran ${t}%`,
    needed: (p: string) => `Harga yang perlu untuk capai sasaran: ${p}`,
    atTargetNow: "Sudah mencapai sasaran margin",
    rrpLine: (sell: string, rrp: string, diff: string) => `Anda jual ${sell}, HQ mencadangkan ${rrp} (${diff})`,
    neededVsRrp: (p: number) =>
      p > 0 ? `Harga yang perlu ${p}% melebihi cadangan HQ` : `Harga yang perlu masih dalam cadangan HQ`,
    noRrp: "Tiada harga cadangan HQ dimasukkan",
    supplyLine: (p: number) =>
      p === 0
        ? "Kos bekalan HQ lebih kurang harga pasaran"
        : `Kos bekalan HQ ${Math.abs(p)}% ${p > 0 ? "lebih mahal" : "lebih murah"} daripada harga pasaran`,
    noSupply: "Tiada harga bekalan HQ untuk dibandingkan dengan pasaran",
    same: "sama",
  },
} as const;

type Strings = (typeof T)[keyof typeof T];

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

/** The price / cost / combined options for one below-target product, all
 *  calculated in code (calc.pricingOptions). The option code thinks is most
 *  realistic gets a small tag. */
function OptionsList({
  o,
  target,
  tl,
  onApplyPrice,
}: {
  o: PricingOptions;
  target: number;
  tl: Strings;
  /** Small screens only: the Suggested price column (with its own Apply) is hidden there. */
  onApplyPrice?: (price: number) => void;
}) {
  const best = (k: PricingOptions["recommended"]) =>
    o.recommended === k ? <span className="chip chip-weekly ml-1.5 align-baseline">{tl.mostRealistic}</span> : null;
  return (
    <div className="mt-2 rounded-md border border-line bg-cream/60 px-3 py-2 text-xs">
      <p className="font-semibold text-muted">{tl.toReach(target)}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {o.price && (
          <li>
            <span className="font-semibold">{tl.optPrice}:</span> {tl.raiseTo} {rm(o.price.newPrice)} (
            {signed(o.price.increasePct)}), {tl.reaches} {pct(o.price.marginPctAfter)}
            {o.price.large && <span className="tag tag-loss ml-1.5 whitespace-normal">{tl.large}</span>}
            {best("price")}
            {onApplyPrice && (
              <span className="mt-1 block sm:hidden">
                <ApplyButton label={tl.apply} price={o.price.newPrice} onApply={onApplyPrice} />
              </span>
            )}
          </li>
        )}
        {o.cost && (
          <li>
            <span className="font-semibold">{tl.optCost}:</span>{" "}
            {o.cost.possible ? (
              <>
                {tl.cutCost(o.cost.ingredient, o.cost.cutPct)} ({tl.saves} {rm(o.cost.savingPerItem)} {tl.perItem}),{" "}
                {tl.reaches} {pct(o.cost.marginPctAfter)}
              </>
            ) : (
              <span className="text-muted">{tl.notPossible(o.cost.ingredient)}</span>
            )}
            {best("cost")}
          </li>
        )}
        {o.combined && (
          <li>
            <span className="font-semibold">{tl.optBoth}:</span>{" "}
            {o.combined.possible ? (
              <>
                {tl.raiseTo} {rm(o.combined.newPrice)} ({signed(o.combined.increasePct)}) {tl.and}{" "}
                {tl.cutCost(o.combined.ingredient, o.combined.cutPct)}, {tl.reaches} {pct(o.combined.marginPctAfter)}
              </>
            ) : (
              <span className="text-muted">{tl.notPossible(o.combined.ingredient)}</span>
            )}
            {best("combined")}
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

/** Short friendly text for each failure. The server's message adds detail. */
const ERROR_TEXT: Record<AnalyzeErrorCode, string> = {
  missing_key: "AI analysis is not set up yet.",
  bad_request: "Your data could not be sent for analysis.",
  timeout: "The AI took too long to answer (over 30 seconds).",
  rate_limit: "The AI is busy or its daily quota is used up.",
  network: "Could not reach the AI service.",
  bad_response: "The AI sent an answer we could not read.",
  provider_error: "The AI service returned an error.",
};

type Failure = Extract<AnalyzeResponse, { ok: false }>;

/** POST /api/analyze and always resolve to an AnalyzeResponse: network
 *  errors, timeouts and non-JSON answers become { ok: false }. */
async function requestAnalysis(body: unknown): Promise<AnalyzeResponse> {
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
      ? { ok: false, error: "timeout", message: "No answer within 35 seconds." }
      : { ok: false, error: "network", message: "Check your internet connection." };
  }
  try {
    const data = (await res.json()) as Partial<AnalyzeResponse> | null;
    if (data && data.ok === true && Array.isArray(data.products)) return data as AnalyzeResponse;
    if (data && data.ok === false && typeof data.error === "string" && data.error in ERROR_TEXT) {
      return data as Failure;
    }
    return {
      ok: false,
      error: res.status === 429 ? "rate_limit" : "bad_response",
      message: `Unexpected answer (HTTP ${res.status}).`,
    };
  } catch {
    return ctrl.signal.aborted
      ? { ok: false, error: "timeout", message: "No answer within 35 seconds." }
      : { ok: false, error: res.status === 429 ? "rate_limit" : "bad_response", message: `Unexpected answer (HTTP ${res.status}).` };
  } finally {
    clearTimeout(timer);
  }
}

export default function AiAdvisor({
  state,
  costings,
  markets,
  target,
  onTargetChange,
  onApplyPrice,
}: {
  state: CostingState;
  costings: ProductCosting[];
  markets: MarketRef[];
  /** The healthy margin target (one setting for the whole app). */
  target: number;
  onTargetChange: (pct: number) => void;
  /** Save a new selling price for a product (localStorage). */
  onApplyPrice: (productId: string, price: number) => void;
}) {
  const [language, setLanguage] = useState<Language>("en");
  const [loading, setLoading] = useState(false);
  // Progress step while analysing: 0 checking, 1 writing, 2 still writing.
  const [phase, setPhase] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  // Prices applied since the advice on screen was written.
  const [stale, setStale] = useState(false);
  const { message: applied, run: confirmApply, dialog } = useConfirmApply();

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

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
      const body = buildAnalyzeRequest(state, priced, markets, language, target);
      setResult(await requestAnalysis(body));
    } catch {
      setResult({ ok: false, error: "bad_request", message: "Could not prepare the analysis." });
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
        title: tl.confirmTitle(product.name, rm(product.sellingPrice), rm(price)),
        body: tl.confirmBody,
        confirmLabel: tl.confirmYes,
        cancelLabel: tl.confirmNo,
      },
      () => onApplyPrice(product.id, price),
      tl.success(product.name, rm(price)),
    );
    if (done && result?.ok) setStale(true);
  }

  const t = T[result?.ok ? result.language : language];
  const tl = T[language];
  const progressText = tl.progress(priced.length)[phase];

  // Franchise: "Can I raise my price?" for every fully costed product (code only).
  const franchise = isFranchise(state);
  const rawById = indexIngredients(state.ingredients);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const checks: RaiseCheck[] =
    franchise && validTarget
      ? priced
          .map((c) => {
            const p = state.products.find((x) => x.id === c.productId);
            return p ? raiseCheck(p, c, rawById, marketByGroup, target) : null;
          })
          .filter((x): x is RaiseCheck => x !== null)
          .sort((a, b) => a.marginPct - b.marginPct)
      : [];
  // Same 3 products the advice route picks (lowest margin first).
  const weakest = lowestMargins(priced, 3);
  const currentPrice = (id: string | undefined) => state.products.find((p) => p.id === id)?.sellingPrice;

  return (
    <div className="flex flex-col gap-5" lang={language}>
      <div className="card p-5">
        <p className="max-w-2xl text-sm text-muted">{tl.intro}</p>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <fieldset className="field-label">
            <legend className="mb-1.5">{tl.language}</legend>
            <div className="inline-flex overflow-hidden rounded-md border border-line-strong" role="group">
              {(["en", "ms"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={language === l}
                  lang={l}
                  onClick={() => setLanguage(l)}
                  className={`px-3.5 py-2.5 text-sm font-medium transition-colors sm:py-1.5 ${
                    language === l ? "bg-crust text-white" : "bg-surface text-ink hover:bg-crust-soft"
                  }`}
                >
                  {l === "en" ? "English" : "Bahasa Melayu"}
                </button>
              ))}
            </div>
          </fieldset>
          <TargetSetting key={language} value={target} onChange={onTargetChange} label={tl.targetLabel} lang={language} />
          <button
            type="button"
            onClick={analyze}
            disabled={loading || !canRun}
            aria-busy={loading}
            className="btn btn-primary"
          >
            {loading ? progressText : tl.run}
          </button>
        </div>
        {loading && (
          <p role="status" className="mt-3 text-sm text-muted">
            {progressText}
          </p>
        )}
        {priced.length === 0 && <p className="mt-3 text-sm text-muted">{tl.needProduct}</p>}
        {notCounted > 0 && <p className="mt-3 text-sm text-muted">{tl.notCounted(notCounted)}</p>}
        {franchise && (
          <div className="mt-3">
            <HqNote lang={language} />
          </div>
        )}
      </div>

      {checks.length > 0 && (
        <section className="card p-4 sm:p-5" aria-labelledby="raise-heading">
          <h3 id="raise-heading" className="label">
            {tl.raiseTitle}
          </h3>
          <p className="mt-1 text-sm text-muted">{tl.raiseNote}</p>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {checks.map((r) => {
              const rrpDiff =
                r.hqRecommendedPrice !== null
                  ? Math.round(r.sellingVsRrpPct as number) === 0
                    ? tl.same
                    : signedPctText(r.sellingPrice, r.hqRecommendedPrice)
                  : null;
              return (
                <li key={r.productId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{r.name}</span>
                    <span className={`chip px-2 py-0.5 text-xs font-semibold ${VERDICT_TONE[r.verdict]}`}>
                      {VERDICT_LABEL[r.verdict][language]}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-0.5 text-xs text-muted">
                    <li>{tl.marginVsTarget(pct(r.marginPct), r.targetPct)}</li>
                    <li>{r.priceNeeded === null ? tl.atTargetNow : tl.needed(rm(r.priceNeeded))}</li>
                    <li>
                      {r.hqRecommendedPrice === null
                        ? tl.noRrp
                        : tl.rrpLine(rm(r.sellingPrice), rm(r.hqRecommendedPrice), rrpDiff as string)}
                    </li>
                    {r.neededVsRrpPct !== null && <li>{tl.neededVsRrp(Math.round(r.neededVsRrpPct))}</li>}
                    <li>{r.supplyVsMarketPct === null ? tl.noSupply : tl.supplyLine(Math.round(r.supplyVsMarketPct))}</li>
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {weakest.length > 0 && (
        <section className="card overflow-x-auto" aria-labelledby="figures-heading" lang={language}>
          <div className="px-4 pt-4 sm:px-5">
            <h3 id="figures-heading" className="label">{tl.figures}</h3>
            <p className="mt-1 text-sm text-muted">{tl.figuresNote}</p>
          </div>
          <table className="ledger mt-2 md:min-w-[720px]">
            <thead>
              <tr>
                <th scope="col">{tl.product}</th>
                <th scope="col" className="num hidden md:table-cell">{tl.price}</th>
                <th scope="col" className="num hidden md:table-cell">{tl.cost}</th>
                <th scope="col" className="num hidden md:table-cell">{tl.profit}</th>
                <th scope="col" className="num">{tl.margin}</th>
                <th scope="col" className="num hidden sm:table-cell">
                  {tl.suggested}
                  {validTarget && <span className="font-normal"> ({target}%)</span>}
                </th>
              </tr>
            </thead>
            <tbody>
              {weakest.map((c, i) => {
                const atTarget = validTarget && (c.marginPct as number) >= target;
                const suggested = validTarget && !atTarget ? priceForTargetMargin(c.costPerItem, target) : null;
                const options = validTarget ? pricingOptionsFor(c, target) : null;
                return (
                  <tr key={c.productId}>
                    <td>
                      <span className="font-medium">
                        {i + 1}. {c.name}
                      </span>
                      {/* Small screens: the three money columns fold in here. */}
                      <span className="mt-0.5 block text-xs text-muted md:hidden">
                        {tl.sellsShort} {rm(c.sellingPrice)} · {tl.costShort} {rm(c.costPerItem)} ·{" "}
                        <span className={c.grossProfit < 0 ? "text-loss" : ""}>
                          {Math.round(c.grossProfit * 100) < 0 ? tl.lossShort : tl.profitShort} {rm(Math.abs(c.grossProfit))}
                        </span>
                      </span>
                      {/* Very small screens: the suggested price folds in too
                          (not needed when the options list below shows it). */}
                      {validTarget && !options && (
                        <span className="mt-0.5 block text-xs sm:hidden">
                          {atTarget || suggested === null ? (
                            <span className="text-muted">{tl.atTargetShort}</span>
                          ) : (
                            <>
                              {tl.suggested} ({target}%){" "}
                              <span className="font-semibold">{rm(suggested)}</span>
                              <span className="text-muted">
                                , {tl.reaches} {pct(marginPct(suggested, c.costPerItem))}
                              </span>
                            </>
                          )}
                        </span>
                      )}
                      {options && (
                        <OptionsList
                          o={options}
                          target={target}
                          tl={tl}
                          onApplyPrice={(price) => applyPrice(c.productId, price)}
                        />
                      )}
                    </td>
                    <td className="num hidden md:table-cell">{rm(c.sellingPrice)}</td>
                    <td className="num hidden md:table-cell">{rm(c.costPerItem)}</td>
                    <td className={`num hidden md:table-cell ${c.grossProfit < 0 ? "text-loss" : ""}`}>
                      {Math.round(c.grossProfit * 100) < 0 ? `${tl.lossLabel} ${rm(-c.grossProfit)}` : rm(c.grossProfit)}
                    </td>
                    <td className="num">
                      <MarginPill value={c.marginPct} target={target} belowText={tl.below(target)} />
                    </td>
                    <td className="num hidden sm:table-cell">
                      {!validTarget ? (
                        "—"
                      ) : atTarget || suggested === null ? (
                        <span className="text-muted">{tl.atTargetShort}</span>
                      ) : (
                        <>
                          <span className="font-semibold">{rm(suggested)}</span>
                          <span className="block text-xs text-muted">
                            {tl.reaches} {pct(marginPct(suggested, c.costPerItem))}
                          </span>
                          {options?.price?.large && <span className="block text-xs text-loss">{tl.large}</span>}
                          <span className="mt-1.5 block">
                            <ApplyButton
                              label={tl.apply}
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
            {tl.errors[result.error] ?? tl.errors.provider_error}
          </p>
          <p className="mt-1 text-muted">
            {result.message} {tl.stillCorrect}
          </p>
          {result.error === "missing_key" && !!result.missing?.length && (
            <p className="mt-2 text-xs text-muted">
              {tl.addKeys}{" "}
              {result.missing.map((name, i) => (
                <span key={name}>
                  {i > 0 && ", "}
                  <code className="rounded bg-surface px-1 text-ink">{name}</code>
                </span>
              ))}
            </p>
          )}
          <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn mt-3">
            {loading ? progressText : tl.tryAgain}
          </button>
        </div>
      )}

      {result?.ok && stale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm">
          <p>{tl.staleMsg}</p>
          <button type="button" onClick={analyze} disabled={loading || !canRun} className="btn btn-sm">
            {loading ? progressText : tl.runAgain}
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
            {t.note}
            {stale && (
              <span id="advice-outdated" className="chip chip-weekly ml-2 align-middle normal-case tracking-normal">
                {t.outdated}
              </span>
            )}
          </h3>

          {result.summary && <p className="mt-3 text-[1.0625rem] leading-relaxed">{result.summary}</p>}

          <h4 className="mt-7 text-sm font-semibold text-muted">{t.weakest}</h4>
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
                        {t.price} {rm(p.sellingPrice)} · {t.cost} {rm(p.costPerItem)} · {t.margin}{" "}
                        <span className={low ? "font-semibold text-loss" : "font-semibold text-ink"}>{pct(p.marginPct)}</span>
                      </p>
                    </div>
                    {/* The figure to act on */}
                    <div className="rounded-lg bg-butter-soft px-4 py-2.5 text-right">
                      {p.alreadyAtTarget || p.suggestedPrice === null ? (
                        <p className="max-w-[14rem] text-sm">{t.atTarget}</p>
                      ) : (
                        <>
                          <p className="text-xs font-medium text-muted">{t.suggested}</p>
                          <p className="text-2xl font-semibold leading-tight">{rm(p.suggestedPrice)}</p>
                          <p className="text-xs text-muted">
                            {t.now} {rm(p.sellingPrice)} · {t.reaches}{" "}
                            <span className="font-semibold text-gain">{pct(p.marginAtSuggestedPct)}</span>
                          </p>
                          {p.id && currentPrice(p.id) !== undefined && (
                            <p className="mt-1.5">
                              {currentPrice(p.id) === p.suggestedPrice ? (
                                <span className="text-xs font-semibold text-gain-strong">{t.applied}</span>
                              ) : (
                                <ApplyButton
                                  label={t.apply}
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
                      <p className="mt-4 text-xs font-semibold text-muted">{t.reasons}</p>
                      <ul className="ml-5 mt-1 list-disc text-sm leading-relaxed">
                        {p.reasons.map((r, j) => <li key={j}>{r}</li>)}
                      </ul>
                    </>
                  )}
                  {p.advice && (
                    <>
                      <p className="mt-3 text-xs font-semibold text-muted">{t.advice}</p>
                      <p className="mt-1 text-sm leading-relaxed">{p.advice}</p>
                    </>
                  )}
                </li>
              );
            })}
          </ol>

          <footer className="mt-6 border-t border-line pt-3 text-xs text-muted">
            <p>
              {t.writtenBy} <span title={result.model}>{result.modelName || result.provider}</span>. {t.figures}.
            </p>
            <p>
              {t.target} {result.targetMarginPct}% · {t.rounded}.
            </p>
          </footer>
        </article>
      )}
      {dialog}
    </div>
  );
}
