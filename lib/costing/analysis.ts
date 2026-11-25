/**
 * Contract between the Products page and app/api/analyze/route.ts.
 * Every number is computed in code (calc.ts) before it reaches Gemini; the
 * model only explains them in words.
 */
import { compareWithMarket, costCut, type ProductCosting } from "./calc";
import type { CostingState, MarketRef } from "./types";

export type Language = "en" | "ms";

export type CostShare = { ingredient: string; costPerItem: number; sharePct: number };

export type MarketSignal = {
  ingredient: string;
  /** + means the bakery pays more than the PriceCatcher median. */
  youPayVsMarketPct: number;
  /** PriceCatcher change vs about a week earlier. */
  marketWeeklyChangePct: number;
};

export type AnalyzeProductInput = {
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
  /** Computed in code (calc.costCut): the biggest ingredient (packaging
   *  excluded) cut by `cutPct`%. Null if no ingredient can be costed. */
  costCut: CostCutInput | null;
};

export type CostCutInput = {
  ingredient: string;
  cutPct: number;
  savingPerItem: number;
};

export type AnalyzeRequest = {
  language: Language;
  targetMarginPct: number;
  products: AnalyzeProductInput[];
};

export type AnalyzedProduct = {
  name: string;
  sellingPrice: number;
  costPerItem: number;
  marginPct: number | null;
  /** Computed in code: lowest price (next RM 0.10) reaching the target. */
  suggestedPrice: number | null;
  marginAtSuggestedPct: number | null;
  alreadyAtTarget: boolean;
  /** From Gemini. */
  reasons: string[];
  advice: string;
};

export type AnalyzeResponse =
  | {
      ok: true;
      model: string;
      language: Language;
      targetMarginPct: number;
      summary: string;
      products: AnalyzedProduct[];
    }
  | {
      ok: false;
      error: "missing_key" | "bad_request" | "gemini_error";
      message: string;
    };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildAnalyzeRequest(
  state: CostingState,
  costings: ProductCosting[],
  markets: MarketRef[],
  language: Language,
  targetMarginPct: number,
): AnalyzeRequest {
  const ingById = new Map(state.ingredients.map((i) => [i.id, i]));
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));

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
      signals.push({
        ingredient: ing.name,
        youPayVsMarketPct: r2(diff),
        marketWeeklyChangePct: r2(market.changePct),
      });
    }

    const cut = costCut(c);
    return {
      name: c.name,
      sellingPrice: r2(c.sellingPrice),
      // Unrounded saving so the server's margin maths matches the page.
      costCut: cut ? { ingredient: cut.ingredientName, cutPct: cut.cutPct, savingPerItem: cut.savingPerItem } : null,
      // Unrounded, so the server's target-price maths matches the page.
      costPerItem: c.costPerItem,
      grossProfit: r2(c.grossProfit),
      marginPct: c.marginPct === null ? null : r2(c.marginPct),
      complete: c.complete,
      topCosts,
      packagingCostPerItem: r2(packaging),
      marketSignals: signals,
    };
  });

  return { language, targetMarginPct, products };
}
