/**
 * Contract between the Products page and app/api/analyze/route.ts.
 * Every number is computed in code (calc.ts) before it reaches the AI
 * (Gemini or ILMU); the model only explains them in words.
 */
import {
  biggestIngredient,
  compareWithMarket,
  effectiveIngredients,
  indexIngredients,
  isFranchise,
  raiseCheck,
  usesHqPrice,
  type BiggestIngredient,
  type ProductCosting,
  type RaiseVerdict,
} from "./calc";
import type { BusinessType, CostingState, MarketRef } from "./types";

export type Language = "en" | "ms";

/** Rewrite every ringgit amount in AI-written text the way the page shows
 *  money: "RM3.5", "RM 3.5", "rm3" -> "RM 3.50"; "RM1,200" -> "RM 1,200.00".
 *  Rounds half up to the sen. Text without amounts is returned unchanged. */
export function formatRmInText(text: string): string {
  return text.replace(/\bRM\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?!\d)/gi, (_m, int: string, dec?: string) => {
    const n = Number(`${int.replace(/,/g, "")}.${dec ?? "0"}`);
    if (!Number.isFinite(n)) return _m;
    const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
    return `RM ${rounded.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  });
}

export type CostShare = { ingredient: string; costPerItem: number; sharePct: number };

export type MarketSignal = {
  ingredient: string;
  /** + means the bakery pays more than the PriceCatcher median. */
  youPayVsMarketPct: number;
  /** PriceCatcher change vs about a week earlier; null for items surveyed
   *  only monthly (no weekly change exists). */
  marketWeeklyChangePct: number | null;
  /** Franchise: the compared price is HQ's supply price, not the outlet's own. */
  fromHq?: boolean;
};

/** Franchise outlets: the "Can I raise my price?" check, computed in code
 *  (calc.raiseCheck). HQ prices are recommendations only. */
export type FranchiseCheck = {
  hqRecommendedPrice: number | null;
  sellingVsRrpPct: number | null;
  priceNeeded: number | null;
  neededVsRrpPct: number | null;
  supplyVsMarketPct: number | null;
  verdict: RaiseVerdict;
};

export const RAISE_VERDICTS: readonly RaiseVerdict[] = ["no_change", "room_to_raise", "raise_carefully", "talk_to_hq"];

export type AnalyzeProductInput = {
  id?: string;
  name: string;
  sellingPrice: number;
  costPerItem: number;
  grossProfit: number;
  marginPct: number | null;
  /** False if some recipe lines could not be costed. */
  complete: boolean;
  topCosts: CostShare[];
  packagingCostPerItem: number;
  marketSignals: MarketSignal[];
  /** Most expensive ingredient per item (packaging excluded), so the route
   *  can compute the price / cost / combined options with
   *  calc.pricingOptions. Null if no ingredient can be costed. */
  biggestIngredient: BiggestIngredient | null;
  /** Franchise mode only. */
  franchise?: FranchiseCheck;
};

export type AnalyzeRequest = {
  language: Language;
  targetMarginPct: number;
  /** Suggested prices round up to this step (RM). Missing = 0.1. */
  roundingStep?: number;
  /** Margin a suggested price should reach (the target, plus the cushion
   *  strategy's points). Missing = targetMarginPct. */
  priceTargetPct?: number;
  products: AnalyzeProductInput[];
  /** Missing = "sme". */
  businessType?: BusinessType;
};

export type AnalyzedProduct = {
  /** Product id from the request, so "Apply" can save the suggested price. */
  id?: string;
  name: string;
  sellingPrice: number;
  costPerItem: number;
  marginPct: number | null;
  /** Computed in code: lowest price (next rounding step, RM 0.10 or 0.50) reaching the target. */
  suggestedPrice: number | null;
  marginAtSuggestedPct: number | null;
  alreadyAtTarget: boolean;
  /** From Gemini. */
  reasons: string[];
  advice: string;
};

/** Why an analysis failed. The page shows a short friendly message for each
 *  and keeps every code-calculated figure working. */
export type AnalyzeErrorCode =
  | "missing_key" // AI not set up (key / model / base URL missing on the server)
  | "bad_request" // the page sent something the route can't use
  | "timeout" // no answer within the time limit
  | "rate_limit" // HTTP 429: quota or rate limit reached
  | "network" // the AI service (or this server) could not be reached
  | "bad_response" // an answer came back but it was not usable JSON
  | "provider_error"; // any other error from the AI service (bad key, 5xx…)

export type AnalyzeResponse =
  | {
      ok: true;
      /** Display name of the AI service, e.g. "Gemini" or "ILMU". */
      provider: string;
      /** Model id that actually answered, e.g. "gemini-3.8-flash". */
      model: string;
      /** Readable name of that model, e.g. "Gemini 3.8 Flash". */
      modelName: string;
      language: Language;
      targetMarginPct: number;
      summary: string;
      products: AnalyzedProduct[];
    }
  | {
      ok: false;
      error: AnalyzeErrorCode;
      message: string;
      /** For missing_key: names (never values) of the env vars to set. */
      missing?: string[];
    };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildAnalyzeRequest(
  state: CostingState,
  costings: ProductCosting[],
  markets: MarketRef[],
  language: Language,
  targetMarginPct: number,
  step: number = 0.1,
  priceTarget: number = targetMarginPct,
): AnalyzeRequest {
  const franchise = isFranchise(state);
  const rawById = indexIngredients(state.ingredients);
  // At the price used for costing (HQ's where it applies), for "you pay vs market".
  const ingById = indexIngredients(effectiveIngredients(state));
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const productById = new Map(state.products.map((p) => [p.id, p]));

  const products = costings.map((c) => {
    const perItem = c.lines
      .filter((l) => l.cost !== null)
      .map((l) => ({ ...l, perItem: (l.cost as number) / c.batchYield }));
    const topCosts = perItem
      .filter((l) => !l.isPackaging)
      .sort((a, b) => b.perItem - a.perItem)
      .slice(0, 4)
      .map((l) => ({
        ingredient: l.ingredientName,
        costPerItem: r2(l.perItem),
        sharePct: c.costPerItem > 0 ? r2((l.perItem / c.costPerItem) * 100) : 0,
      }));
    const packaging = perItem.filter((l) => l.isPackaging).reduce((s, l) => s + l.perItem, 0);

    const signals: MarketSignal[] = [];
    for (const l of c.lines) {
      const ing = ingById.get(l.ingredientId);
      const market = ing?.marketGroup ? marketByGroup.get(ing.marketGroup) : undefined;
      if (!ing || !market) continue;
      const diff = compareWithMarket(ing, market);
      if (diff === null || signals.some((s) => s.ingredient === ing.name)) continue;
      const raw = rawById.get(l.ingredientId);
      signals.push({
        ingredient: ing.name,
        youPayVsMarketPct: r2(diff),
        marketWeeklyChangePct: market.changePct === null ? null : r2(market.changePct),
        ...(raw && usesHqPrice(raw, franchise) ? { fromHq: true } : {}),
      });
    }

    const product = productById.get(c.productId);
    const check = franchise && product ? raiseCheck(product, c, rawById, marketByGroup, targetMarginPct, step) : null;
    const rd = (n: number | null) => (n === null ? null : r2(n));

    return {
      id: c.productId,
      name: c.name,
      sellingPrice: r2(c.sellingPrice),
      // Unrounded, so the server's options match the page exactly.
      biggestIngredient: biggestIngredient(c),
      // Unrounded, so the server's target-price maths matches the page.
      costPerItem: c.costPerItem,
      grossProfit: r2(c.grossProfit),
      marginPct: c.marginPct === null ? null : r2(c.marginPct),
      complete: c.complete,
      topCosts,
      packagingCostPerItem: r2(packaging),
      marketSignals: signals,
      ...(check
        ? {
            franchise: {
              hqRecommendedPrice: check.hqRecommendedPrice,
              sellingVsRrpPct: rd(check.sellingVsRrpPct),
              priceNeeded: check.priceNeeded,
              neededVsRrpPct: rd(check.neededVsRrpPct),
              supplyVsMarketPct: rd(check.supplyVsMarketPct),
              verdict: check.verdict,
            },
          }
        : {}),
    };
  });

  return { language, targetMarginPct, roundingStep: step, priceTargetPct: priceTarget, products, ...(franchise ? { businessType: "franchise" as const } : {}) };
}
