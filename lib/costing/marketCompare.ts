import { convert } from "./calc";
import type { Ingredient, MarketRef } from "./types";

/**
 * Market Prices page: the owner's own and HQ prices side by side with the
 * KPDN (PriceCatcher) market price. Every price is restated for the KPDN
 * pack (e.g. "1kg", "30 biji"), so the columns can be read across directly.
 * Nothing here is estimated: own and HQ prices are only what the owner typed
 * (or the labelled sample data), market prices only the PriceCatcher file.
 */

/** Within this many percent of the market price counts as "about the same". */
export const MARKET_SAME_BAND_PCT = 2;

export type Verdict = "above" | "same" | "below";

export function verdictOf(pct: number): Verdict {
  return pct > MARKET_SAME_BAND_PCT ? "above" : pct < -MARKET_SAME_BAND_PCT ? "below" : "same";
}

export type PriceDiff = {
  /** The price restated for one KPDN pack, in RM. */
  price: number;
  /** price minus the KPDN price, in RM per KPDN pack. Positive = dearer. */
  diffRm: number;
  /** Same difference in % of the KPDN price. */
  diffPct: number;
  verdict: Verdict;
};

export type ComparisonRow = {
  ing: Ingredient;
  market: MarketRef;
  /** The owner's own purchase price. */
  own: PriceDiff;
  /** HQ's supply price; null when HQ does not supply this ingredient. */
  hq: PriceDiff | null;
};

/** `packPrice` for `packSize` `packUnit`, restated for the KPDN pack. Null
 *  when the units can't be converted (e.g. g vs ml) or the pack is invalid. */
function forMarketPack(packPrice: number, ing: Ingredient, market: MarketRef): number | null {
  if (market.packSize === null || market.packUnit === null || !(ing.packSize > 0)) return null;
  const marketPackInMyUnit = convert(market.packSize, market.packUnit, ing.packUnit);
  if (marketPackInMyUnit === null) return null;
  return (packPrice * marketPackInMyUnit) / ing.packSize;
}

function diff(packPrice: number, ing: Ingredient, market: MarketRef): PriceDiff | null {
  const price = forMarketPack(packPrice, ing, market);
  if (price === null || !(market.price > 0)) return null;
  const diffPct = ((price - market.price) / market.price) * 100;
  return { price, diffRm: price - market.price, diffPct, verdict: verdictOf(diffPct) };
}

export const hasHqPrice = (ing: Ingredient) => typeof ing.hqSupplyPrice === "number" && ing.hqSupplyPrice > 0;

export type Comparison = {
  rows: ComparisonRow[];
  /** Ingredients (not packaging) with no usable KPDN match: not linked, the
   *  item is missing from the price file, or the units don't convert. */
  unmatched: Ingredient[];
};

/** Every ingredient that can be set against its KPDN market price. */
export function compareIngredients(ingredients: Ingredient[], markets: MarketRef[]): Comparison {
  const byGroup = new Map(markets.map((m) => [m.group, m]));
  const rows: ComparisonRow[] = [];
  const unmatched: Ingredient[] = [];
  for (const ing of ingredients) {
    const market = ing.marketGroup ? byGroup.get(ing.marketGroup) : undefined;
    const own = market ? diff(ing.purchasePrice, ing, market) : null;
    if (!market || !own) {
      if (!ing.isPackaging) unmatched.push(ing);
      continue;
    }
    const hq = hasHqPrice(ing) ? diff(ing.hqSupplyPrice as number, ing, market) : null;
    rows.push({ ing, market, own, hq });
  }
  return { rows, unmatched };
}

/** SME view: the biggest overpayment first. */
export function smeOrder(rows: ComparisonRow[]): ComparisonRow[] {
  return [...rows].sort((a, b) => b.own.diffPct - a.own.diffPct || a.ing.name.localeCompare(b.ing.name));
}

/** Franchise view: HQ-supplied rows first (biggest HQ mark-up first), then
 *  what the outlet buys itself. */
export function franchiseOrder(rows: ComparisonRow[]): ComparisonRow[] {
  return [...rows].sort((a, b) => {
    if (!!a.hq !== !!b.hq) return a.hq ? -1 : 1;
    const pa = a.hq?.diffPct ?? a.own.diffPct;
    const pb = b.hq?.diffPct ?? b.own.diffPct;
    return pb - pa || a.ing.name.localeCompare(b.ing.name);
  });
}

/** Simple average of the % differences (each ingredient counts once). */
export function averagePct(diffs: PriceDiff[]): number | null {
  return diffs.length === 0 ? null : diffs.reduce((s, d) => s + d.diffPct, 0) / diffs.length;
}
