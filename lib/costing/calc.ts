/**
 * Costing maths. Pure functions, no I/O, no LLM: every number shown on the
 * Products page and sent to the AI advisor is computed here.
 *
 * Only type imports, so this file also runs directly under Node's type
 * stripping (see scripts/check_costing.ts).
 */
import type {
  CostingState,
  Ingredient,
  MarketRef,
  Product,
  RecipeLine,
  Unit,
} from "./types";

/** Default healthy margin target. Products below the target are highlighted.
 *  The user can change it on /products ("Healthy margin target"); read the
 *  current value with marginTarget(state), never this constant directly. */
export const LOW_MARGIN_PCT = 65;

/** Allowed range for the healthy margin target (the advice route needs < 95). */
export const TARGET_MIN_PCT = 1;
export const TARGET_MAX_PCT = 94;

export function isValidTarget(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= TARGET_MIN_PCT && n <= TARGET_MAX_PCT;
}

/** The one healthy-margin setting every page uses (saved with the costing
 *  state in localStorage), or the default. */
export function marginTarget(state: Pick<CostingState, "targetMarginPct">): number {
  return isValidTarget(state.targetMarginPct) ? state.targetMarginPct : LOW_MARGIN_PCT;
}

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

type Dimension = "mass" | "volume" | "count";

const UNIT_INFO: Record<Unit, { dim: Dimension; toBase: number }> = {
  g: { dim: "mass", toBase: 1 },
  kg: { dim: "mass", toBase: 1000 },
  ml: { dim: "volume", toBase: 1 },
  l: { dim: "volume", toBase: 1000 },
  // Eggs come in "biji"; packaging in "pcs". Both are simple counts.
  biji: { dim: "count", toBase: 1 },
  pcs: { dim: "count", toBase: 1 },
};

const BASE_UNIT: Record<Dimension, string> = { mass: "g", volume: "ml", count: "pc" };

export function isUnit(u: unknown): u is Unit {
  return typeof u === "string" && u in UNIT_INFO;
}

/** Convert a quantity between units of the same dimension; null if impossible
 *  (e.g. g -> ml: no density is assumed). */
export function convert(qty: number, from: Unit, to: Unit): number | null {
  const a = UNIT_INFO[from];
  const b = UNIT_INFO[to];
  if (!a || !b || a.dim !== b.dim) return null;
  return (qty * a.toBase) / b.toBase;
}

export function compatibleUnits(unit: Unit): Unit[] {
  const dim = UNIT_INFO[unit].dim;
  return (Object.keys(UNIT_INFO) as Unit[]).filter((u) => UNIT_INFO[u].dim === dim);
}

/** RM per base unit (per g, per ml or per piece). Null if the pack is invalid. */
export function pricePerBaseUnit(ing: Pick<Ingredient, "purchasePrice" | "packSize" | "packUnit">): number | null {
  if (!(ing.packSize > 0) || !(ing.purchasePrice >= 0)) return null;
  return ing.purchasePrice / (ing.packSize * UNIT_INFO[ing.packUnit].toBase);
}

export function baseUnitLabel(unit: Unit): string {
  return BASE_UNIT[UNIT_INFO[unit].dim];
}

/** Smallest unit a recipe line should start in for an ingredient bought in
 *  `packUnit`: g for mass, ml for volume, and the ingredient's own count unit
 *  (biji or pcs). Never kg or l, so "100" can't silently mean 100 kg. */
export function recipeUnitFor(packUnit: Unit): Unit {
  const dim = UNIT_INFO[packUnit].dim;
  return dim === "mass" ? "g" : dim === "volume" ? "ml" : packUnit;
}

// ---------------------------------------------------------------------------
// Product costing
// ---------------------------------------------------------------------------

export type LineCosting = {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: Unit;
  isPackaging: boolean;
  /** Cost of this line for the whole batch, or null if it can't be costed. */
  cost: number | null;
  /** Why this line can't be costed; the page turns the code into text. */
  error?: LineError;
};

export type LineError =
  | { code: "deleted" }
  | { code: "negative" }
  | { code: "pack" }
  | { code: "convert"; from: string; to: string };

export type ProductCosting = {
  productId: string;
  name: string;
  sellingPrice: number;
  batchYield: number;
  batchCost: number;
  costPerItem: number;
  grossProfit: number;
  /** Null when the selling price is 0 or the recipe is empty. */
  marginPct: number | null;
  lines: LineCosting[];
  /** False when the recipe is empty: cost and profit are then unknown
   *  (shown as "—"), not zero. */
  hasRecipe: boolean;
  /** False when at least one recipe line could not be costed. */
  complete: boolean;
  /** Margin below the healthy margin target. */
  lowMargin: boolean;
};

export function lineCost(line: RecipeLine, ing: Ingredient | undefined): LineCosting {
  const base = {
    ingredientId: line.ingredientId,
    ingredientName: ing?.name ?? "(deleted ingredient)",
    quantity: line.quantity,
    unit: line.unit,
    isPackaging: !!ing?.isPackaging,
  };
  if (!ing) return { ...base, cost: null, error: { code: "deleted" } };
  if (!(line.quantity >= 0)) return { ...base, cost: null, error: { code: "negative" } };
  const perBase = pricePerBaseUnit(ing);
  if (perBase === null) return { ...base, cost: null, error: { code: "pack" } };
  const qtyInPackUnit = convert(line.quantity, line.unit, ing.packUnit);
  if (qtyInPackUnit === null) {
    return { ...base, cost: null, error: { code: "convert", from: line.unit, to: ing.packUnit } };
  }
  const qtyBase = line.quantity * UNIT_INFO[line.unit].toBase;
  return { ...base, cost: qtyBase * perBase };
}

const toSen = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function marginPct(sellingPrice: number, cost: number): number | null {
  return sellingPrice > 0 ? ((sellingPrice - cost) / sellingPrice) * 100 : null;
}

export function costProduct(
  product: Product,
  ingredientsById: Map<string, Ingredient>,
  targetPct: number = LOW_MARGIN_PCT,
): ProductCosting {
  const lines = product.recipe.map((l) => lineCost(l, ingredientsById.get(l.ingredientId)));
  const hasRecipe = lines.length > 0;
  const batchCost = lines.reduce((sum, l) => sum + (l.cost ?? 0), 0);
  const yieldN = product.batchYield > 0 ? product.batchYield : 1;
  const costPerItem = batchCost / yieldN;
  // No recipe: the cost is unknown, so there is no margin (not 100%).
  // From the sen-rounded price and cost, so the margin matches the RM figures shown beside it.
  const margin = hasRecipe ? marginPct(toSen(product.sellingPrice), toSen(costPerItem)) : null;
  return {
    productId: product.id,
    name: product.name,
    sellingPrice: product.sellingPrice,
    batchYield: yieldN,
    batchCost,
    costPerItem,
    grossProfit: product.sellingPrice - costPerItem,
    marginPct: margin,
    lines,
    hasRecipe,
    complete: lines.every((l) => l.cost !== null),
    lowMargin: margin !== null && margin < targetPct,
  };
}

export function indexIngredients(ingredients: Ingredient[]): Map<string, Ingredient> {
  return new Map(ingredients.map((i) => [i.id, i]));
}

// ---------------------------------------------------------------------------
// Business type (SME / franchise outlet)
// ---------------------------------------------------------------------------

export function isFranchise(state: Pick<CostingState, "businessType">): boolean {
  return state.businessType === "franchise";
}

/** True when this ingredient's cost comes from HQ (franchise mode only). */
export function usesHqPrice(ing: Ingredient, franchise: boolean): boolean {
  return franchise && typeof ing.hqSupplyPrice === "number" && ing.hqSupplyPrice > 0;
}

/** The price the outlet really pays per pack: HQ's supply price for
 *  HQ-supplied ingredients in franchise mode, else the purchase price. */
export function effectiveIngredient(ing: Ingredient, franchise: boolean): Ingredient {
  return usesHqPrice(ing, franchise) ? { ...ing, purchasePrice: ing.hqSupplyPrice as number } : ing;
}

/** Every ingredient at the price used for costing (see effectiveIngredient). */
export function effectiveIngredients(state: Pick<CostingState, "ingredients" | "businessType">): Ingredient[] {
  const franchise = isFranchise(state);
  return state.ingredients.map((i) => effectiveIngredient(i, franchise));
}

export function costAll(state: CostingState): ProductCosting[] {
  const byId = indexIngredients(effectiveIngredients(state));
  const target = marginTarget(state);
  return state.products.map((p) => costProduct(p, byId, target));
}

export type MarginSummary = {
  /** Fully costed products with a believable margin, the only ones counted below. */
  counted: ProductCosting[];
  /** Products left out (no recipe, a line that can't be costed, or no price).
   *  Outliers are not included here; they are listed separately. */
  notCounted: number;
  /** Fully costed, but the margin is outside OUTLIER_MARGIN_PCT (almost
   *  always a typing mistake, e.g. 100 kg instead of 100 g). Left out of the
   *  average, highest, lowest and the profit headline; shown as "Check these
   *  products". */
  outliers: ProductCosting[];
  average: number | null;
  highest: ProductCosting | null;
  lowest: ProductCosting | null;
};

/** Margins below -100% (cost more than twice the price) or above 100% are
 *  treated as probable data mistakes, not real results. */
export const OUTLIER_MARGIN_PCT = 100;

export function isOutlier(c: ProductCosting): boolean {
  return isFullyCosted(c) && Math.abs(c.marginPct as number) > OUTLIER_MARGIN_PCT;
}

/** Average, highest and lowest margin over fully costed, believable products only. */
export function marginSummary(costings: ProductCosting[]): MarginSummary {
  const outliers = costings.filter(isOutlier);
  const counted = costings.filter((c) => isFullyCosted(c) && !isOutlier(c));
  const m = (c: ProductCosting) => c.marginPct as number;
  return {
    counted,
    notCounted: costings.length - counted.length - outliers.length,
    outliers,
    average: counted.length ? counted.reduce((s, c) => s + m(c), 0) / counted.length : null,
    highest: counted.reduce<ProductCosting | null>((b, c) => (b === null || m(c) > m(b) ? c : b), null),
    lowest: counted.reduce<ProductCosting | null>((b, c) => (b === null || m(c) < m(b) ? c : b), null),
  };
}

/** True when the product has at least one recipe line, every line could be
 *  costed and it has a selling price, so its margin can be trusted. */
export function isFullyCosted(c: ProductCosting): boolean {
  return c.lines.length > 0 && c.complete && c.marginPct !== null;
}

/** A month is 52 ÷ 12 weeks. */
export const WEEKS_PER_MONTH = 52 / 12;

/** Gross profit per month from profit per item and the owner's weekly
 *  estimate. Only ever built from numbers the owner typed. */
export const monthlyGross = (perItem: number, weeklySales: number) => perItem * weeklySales * WEEKS_PER_MONTH;

export type Priority = "high" | "medium" | "good";

/** How urgent a product's margin is, from the Settings values:
 *  - high:   more than `warnPts` percentage points below the target
 *  - medium: below the target, but within `warnPts` of it
 *  - good:   at or above the target
 *  Null when there is no believable margin to judge (no recipe, a line that
 *  can't be costed, no price, or a probable typing mistake). */
export function priorityOf(c: ProductCosting, targetPct: number, warnPts: number): Priority | null {
  if (!isFullyCosted(c) || isOutlier(c)) return null;
  const m = c.marginPct as number;
  if (m >= targetPct) return "good";
  return targetPct - m > warnPts ? "high" : "medium";
}

// ---------------------------------------------------------------------------
// Risky: on target today, but with a warning sign
// ---------------------------------------------------------------------------

/** A weekly market price rise above this (%) is worth a warning. */
export const PRICE_RISE_PCT = 5;
/** Rise tried on a product's most expensive ingredient. */
export const RISK_SHOCK_PCT = 10;

export type RiskReason =
  /** Margin is no more than the Settings warning threshold above the target. */
  | { kind: "near"; points: number }
  /** A RISK_SHOCK_PCT rise in the most expensive ingredient (packaging
   *  excluded) would put the margin below the target. */
  | { kind: "shock"; ingredientId: string; ingredient: string; marginAfter: number }
  /** An ingredient's market price rose more than PRICE_RISE_PCT this week. */
  | { kind: "market"; ingredientId: string; ingredient: string; risePct: number };

/** Why a product at or above the target is risky; empty if it is not. Products
 *  below the target, or without a believable margin, are never risky. */
export function riskReasons(
  c: ProductCosting,
  ingredientsById: Map<string, Ingredient>,
  marketByGroup: Map<string, MarketRef>,
  targetPct: number,
  warnPts: number,
): RiskReason[] {
  if (priorityOf(c, targetPct, warnPts) !== "good") return [];
  const reasons: RiskReason[] = [];
  const points = (c.marginPct as number) - targetPct;
  if (points <= warnPts + 1e-9) reasons.push({ kind: "near", points });

  // Cost per ingredient (an ingredient used on two lines counts once).
  const costs = new Map<string, { name: string; cost: number; packaging: boolean }>();
  for (const l of c.lines) {
    const x = costs.get(l.ingredientId) ?? { name: l.ingredientName, cost: 0, packaging: l.isPackaging };
    x.cost += l.cost ?? 0;
    costs.set(l.ingredientId, x);
  }
  const top = [...costs.entries()].filter(([, x]) => !x.packaging && x.cost > 0).sort((a, b) => b[1].cost - a[1].cost)[0];
  if (top) {
    const after = marginPct(c.sellingPrice, c.costPerItem + (top[1].cost / c.batchYield) * (RISK_SHOCK_PCT / 100));
    if (after !== null && after < targetPct) {
      reasons.push({ kind: "shock", ingredientId: top[0], ingredient: top[1].name, marginAfter: after });
    }
  }

  const rises: Extract<RiskReason, { kind: "market" }>[] = [];
  for (const [id, x] of costs) {
    const group = ingredientsById.get(id)?.marketGroup;
    const rise = group ? marketByGroup.get(group)?.changePct : null;
    if (typeof rise === "number" && rise > PRICE_RISE_PCT) {
      rises.push({ kind: "market", ingredientId: id, ingredient: x.name, risePct: rise });
    }
  }
  return [...reasons, ...rises.sort((a, b) => b.risePct - a.risePct)];
}

export type RiskyProduct = { costing: ProductCosting; reasons: RiskReason[] };

/** Every risky product, lowest margin first. */
export function riskyProducts(
  state: CostingState,
  costings: ProductCosting[],
  markets: MarketRef[],
  warnPts: number,
): RiskyProduct[] {
  const byId = indexIngredients(state.ingredients);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));
  const target = marginTarget(state);
  return costings
    .map((costing) => ({ costing, reasons: riskReasons(costing, byId, marketByGroup, target, warnPts) }))
    .filter((r) => r.reasons.length > 0)
    .sort((a, b) => (a.costing.marginPct as number) - (b.costing.marginPct as number));
}

/** Products with a margin, lowest margin first, at most `n`. Same rule the
 *  advice route uses to pick its 3 weakest products. */
export function lowestMargins(costings: ProductCosting[], n: number): ProductCosting[] {
  return costings
    .filter((c) => c.marginPct !== null)
    .sort((a, b) => (a.marginPct as number) - (b.marginPct as number))
    .slice(0, n);
}

/** Product with the highest margin, or null if no product has one. */
export function highestMargin(costings: ProductCosting[]): ProductCosting | null {
  return costings.reduce<ProductCosting | null>(
    (best, c) => (c.marginPct !== null && (best === null || c.marginPct > (best.marginPct as number)) ? c : best),
    null,
  );
}

export type CostCut = {
  ingredientName: string;
  cutPct: number;
  /** RM saved per item. */
  savingPerItem: number;
  costPerItemAfter: number;
  marginPctAfter: number | null;
};

/** Cost-cut scenario used on the advice tab and sent to the AI prompt. */
export const COST_CUT_PCT = 10;

/** What happens if the product's most expensive ingredient (packaging
 *  excluded) is cut by `cutPct` percent. Null if no ingredient line can be
 *  costed. */
export function costCut(c: ProductCosting, cutPct = COST_CUT_PCT): CostCut | null {
  const top = c.lines
    .filter((l) => !l.isPackaging && l.cost !== null && (l.cost as number) > 0)
    .sort((a, b) => (b.cost as number) - (a.cost as number))[0];
  if (!top) return null;
  const savingPerItem = ((top.cost as number) / c.batchYield) * (cutPct / 100);
  const costPerItemAfter = c.costPerItem - savingPerItem;
  return {
    ingredientName: top.ingredientName,
    cutPct,
    savingPerItem,
    costPerItemAfter,
    marginPctAfter: marginPct(c.sellingPrice, costPerItemAfter),
  };
}

// ---------------------------------------------------------------------------
// Two-way pricing advice (price option / cost option / combined)
// ---------------------------------------------------------------------------

/** A price rise above this is flagged "Large increase - customers may notice". */
export const LARGE_INCREASE_PCT = 15;
/** The combined option raises the price by at most this much. */
export const COMBINED_MAX_INCREASE_PCT = 10;
/** Cutting the biggest ingredient by more than this is not counted as a
 *  reasonable cost option on its own. */
export const REASONABLE_CUT_PCT = 15;

export type BiggestIngredient = { name: string; costPerItem: number };

/** Most expensive ingredient per item, packaging excluded. */
export function biggestIngredient(c: ProductCosting): BiggestIngredient | null {
  const top = c.lines
    .filter((l) => !l.isPackaging && l.cost !== null && (l.cost as number) > 0)
    .sort((a, b) => (b.cost as number) - (a.cost as number))[0];
  return top ? { name: top.ingredientName, costPerItem: (top.cost as number) / c.batchYield } : null;
}

export type PriceOption = {
  newPrice: number;
  increasePct: number;
  marginPctAfter: number | null;
  /** More than LARGE_INCREASE_PCT: "Large increase - customers may notice". */
  large: boolean;
};

export type CostOption = {
  ingredient: string;
  /** Whole percent to cut the ingredient by (rounded up so the target is reached). */
  cutPct: number;
  savingPerItem: number;
  marginPctAfter: number | null;
  /** False if even removing the whole ingredient would not reach the target. */
  possible: boolean;
  /** Possible and at most REASONABLE_CUT_PCT. */
  reasonable: boolean;
};

export type CombinedOption = {
  newPrice: number;
  increasePct: number;
  ingredient: string;
  cutPct: number;
  savingPerItem: number;
  marginPctAfter: number | null;
  possible: boolean;
};

export type PricingOptions = {
  price: PriceOption | null;
  cost: CostOption | null;
  /** Only when neither the price nor the cost option is reasonable alone. */
  combined: CombinedOption | null;
  /** The most realistic option, chosen in code: a price rise up to +15%,
   *  else a reasonable cost cut, else the combined option. */
  recommended: "price" | "cost" | "combined";
};

/** Whole-percent cut of the biggest ingredient that brings the cost per item
 *  down to what `price` allows at the target margin. */
function cutToReach(price: number, cost: number, biggest: BiggestIngredient | null, targetPct: number) {
  const need = cost - price * (1 - targetPct / 100);
  if (!biggest || !(biggest.costPerItem > 0)) return null;
  if (need <= 0) return { cutPct: 0, saving: 0, possible: true };
  const raw = (need / biggest.costPerItem) * 100;
  // Round the % up (with float noise removed) so the target is really reached.
  const cutPct = Math.ceil(Math.round(raw * 1000) / 1000);
  const capped = Math.min(cutPct, 100);
  return { cutPct: capped, saving: (biggest.costPerItem * capped) / 100, possible: cutPct <= 100 };
}

/** Options to bring a below-target product up to the target margin. Null if
 *  the product is already at or above the target or has no margin. Pure
 *  numbers in, so the page and the advice route compute the same thing. */
export function pricingOptions(
  input: { sellingPrice: number; costPerItem: number; biggest: BiggestIngredient | null },
  targetPct: number,
  step: number = 0.1,
): PricingOptions | null {
  const { sellingPrice: sp, costPerItem: cost, biggest } = input;
  const m = marginPct(sp, cost);
  if (m === null || m >= targetPct) return null;

  const p = priceForTargetMargin(cost, targetPct, step);
  const price: PriceOption | null =
    p === null
      ? null
      : {
          newPrice: p,
          increasePct: (p / sp - 1) * 100,
          marginPctAfter: marginPct(p, cost),
          large: (p / sp - 1) * 100 > LARGE_INCREASE_PCT,
        };

  const c = cutToReach(sp, cost, biggest, targetPct);
  const costOpt: CostOption | null =
    c && biggest
      ? {
          ingredient: biggest.name,
          cutPct: c.cutPct,
          savingPerItem: c.saving,
          marginPctAfter: marginPct(sp, cost - c.saving),
          possible: c.possible,
          reasonable: c.possible && c.cutPct <= REASONABLE_CUT_PCT,
        }
      : null;

  let combined: CombinedOption | null = null;
  const priceOk = price !== null && !price.large;
  if (!priceOk && !costOpt?.reasonable && biggest) {
    // At most +10%, rounded DOWN to the rounding step (float noise removed).
    const stepSen = Math.round(step * 100);
    const np = Math.max(
      sp,
      (Math.floor(Math.round(sp * (1 + COMBINED_MAX_INCREASE_PCT / 100) * 10000) / (stepSen * 100)) * stepSen) / 100,
    );
    const c2 = cutToReach(np, cost, biggest, targetPct);
    if (c2) {
      combined = {
        newPrice: np,
        increasePct: (np / sp - 1) * 100,
        ingredient: biggest.name,
        cutPct: c2.cutPct,
        savingPerItem: c2.saving,
        marginPctAfter: marginPct(np, cost - c2.saving),
        possible: c2.possible && c2.cutPct <= REASONABLE_CUT_PCT,
      };
    }
  }

  const recommended: PricingOptions["recommended"] = priceOk
    ? "price"
    : costOpt?.reasonable
      ? "cost"
      : combined?.possible
        ? "combined"
        : "price";
  return { price, cost: costOpt, combined, recommended };
}

/** pricingOptions for a costed product. */
export function pricingOptionsFor(c: ProductCosting, targetPct: number, step: number = 0.1): PricingOptions | null {
  return pricingOptions(
    { sellingPrice: c.sellingPrice, costPerItem: c.costPerItem, biggest: biggestIngredient(c) },
    targetPct,
    step,
  );
}

/** Lowest selling price (rounded up to the next `step`, RM 0.10 or RM 0.50)
 *  that reaches the target gross margin. Null if the target is not below 100%. */
export function priceForTargetMargin(costPerItem: number, targetPct: number, step: number = 0.1): number | null {
  if (!(targetPct < 100) || !(costPerItem >= 0)) return null;
  const exact = costPerItem / (1 - targetPct / 100);
  // Work in sen and round up, to avoid floating-point noise such as 2.3000000004 -> 2.40.
  const stepSen = Math.round(step * 100);
  return (Math.ceil(Math.round(exact * 10000) / (stepSen * 100)) * stepSen) / 100;
}

// ---------------------------------------------------------------------------
// What-if
// ---------------------------------------------------------------------------

export type WhatIfRow = {
  productId: string;
  name: string;
  before: ProductCosting;
  after: ProductCosting;
  costChange: number;
  /** Percentage-point change in margin; null if either margin is null. */
  marginChangePts: number | null;
};

/** Re-cost every product that uses `ingredientId` with its price changed by
 *  `pct` percent. */
export function whatIf(state: CostingState, ingredientId: string, pct: number): WhatIfRow[] {
  // The price that changes is the one used for costing (HQ's, if HQ supplies it).
  const current = effectiveIngredients(state);
  const changed = current.map((i) =>
    i.id === ingredientId ? { ...i, purchasePrice: i.purchasePrice * (1 + pct / 100) } : i,
  );
  const before = indexIngredients(current);
  const after = indexIngredients(changed);
  const target = marginTarget(state);
  return state.products
    .filter((p) => p.recipe.some((l) => l.ingredientId === ingredientId))
    .map((p) => {
      const b = costProduct(p, before, target);
      const a = costProduct(p, after, target);
      return {
        productId: p.id,
        name: p.name,
        before: b,
        after: a,
        costChange: a.costPerItem - b.costPerItem,
        marginChangePts:
          a.marginPct !== null && b.marginPct !== null ? a.marginPct - b.marginPct : null,
      };
    });
}

/** Purchase price after a `pct` percent change (same formula as whatIf). */
export function changedPrice(purchasePrice: number, pct: number): number {
  return purchasePrice * (1 + pct / 100);
}

/** Make a what-if change permanent: the price used for costing (the HQ
 *  supply price for HQ-supplied ingredients in franchise mode, else the
 *  purchase price) is changed by `pct` percent, rounded to the sen. */
export function applyPriceChange(state: CostingState, ingredientId: string, pct: number): CostingState {
  const franchise = isFranchise(state);
  const r = (n: number) => Math.round(changedPrice(n, pct) * 100) / 100;
  return {
    ...state,
    ingredients: state.ingredients.map((i) =>
      i.id !== ingredientId
        ? i
        : usesHqPrice(i, franchise)
          ? { ...i, hqSupplyPrice: r(i.hqSupplyPrice as number), demo: undefined }
          : { ...i, purchasePrice: r(i.purchasePrice), demo: undefined },
    ),
  };
}

/** Make a suggested selling price permanent (Pricing advice "Apply"). The
 *  price is rounded to the sen; anything not above 0 or not finite leaves the
 *  state unchanged. */
export function applySellingPrice(state: CostingState, productId: string, price: number): CostingState {
  if (!Number.isFinite(price) || !(price > 0)) return state;
  return {
    ...state,
    products: state.products.map((p) =>
      p.id === productId ? { ...p, sellingPrice: Math.round(price * 100) / 100, demo: undefined } : p,
    ),
  };
}

// ---------------------------------------------------------------------------
// Market prices
// ---------------------------------------------------------------------------

/** Parse a PriceCatcher unit label such as "227g", "1kg", "30 biji",
 *  "1 liter" or "+-450g" (about 450 g) into a pack size and unit. Null if not
 *  convertible. */
export function parsePackLabel(label: string): { size: number; unit: Unit } | null {
  const m = /^\s*(?:\+-|±)?\s*(\d+(?:\.\d+)?)\s*([a-z]+)\s*$/i.exec(label);
  if (!m) return null;
  const size = Number(m[1]);
  const raw = m[2].toLowerCase();
  const unit: Unit | null =
    raw === "g" || raw === "gm" ? "g"
    : raw === "kg" ? "kg"
    : raw === "ml" ? "ml"
    : raw === "l" || raw === "liter" || raw === "litre" ? "l"
    : raw === "biji" ? "biji"
    : null;
  return unit && size > 0 ? { size, unit } : null;
}

/** How the user's purchase price compares with the market price, per base
 *  unit. Positive = the user pays more than the market median. */
export function compareWithMarket(ing: Ingredient, market: MarketRef): number | null {
  if (market.packSize === null || market.packUnit === null) return null;
  const mine = pricePerBaseUnit(ing);
  const theirs = pricePerBaseUnit({
    purchasePrice: market.price,
    packSize: market.packSize,
    packUnit: market.packUnit,
  });
  if (mine === null || theirs === null || theirs === 0) return null;
  if (UNIT_INFO[ing.packUnit].dim !== UNIT_INFO[market.packUnit].dim) return null;
  return ((mine - theirs) / theirs) * 100;
}

/** HQ supply price vs the KPDN market price, per base unit, in %. Positive =
 *  HQ charges more than the market. Null without an HQ price or a market. */
export function hqVsMarket(ing: Ingredient, market: MarketRef | undefined): number | null {
  if (!market || !(typeof ing.hqSupplyPrice === "number" && ing.hqSupplyPrice > 0)) return null;
  return compareWithMarket({ ...ing, purchasePrice: ing.hqSupplyPrice }, market);
}

// ---------------------------------------------------------------------------
// Franchise: "Can I raise my price?"
// ---------------------------------------------------------------------------

/** HQ supplies costing this much more than the market (cost-weighted, %)
 *  count as "expensive": worth raising with HQ before raising prices. */
export const HQ_SUPPLY_HIGH_PCT = 10;

export type RaiseVerdict = "no_change" | "room_to_raise" | "raise_carefully" | "talk_to_hq";

export type RaiseCheck = {
  productId: string;
  name: string;
  sellingPrice: number;
  marginPct: number;
  targetPct: number;
  /** Lowest price (next RM 0.10) that reaches the target; null if already there. */
  priceNeeded: number | null;
  /** HQ's recommended price, if the outlet entered one. */
  hqRecommendedPrice: number | null;
  /** Current selling price vs HQ's recommendation, in %. */
  sellingVsRrpPct: number | null;
  /** priceNeeded vs HQ's recommendation, in % (positive = above it). */
  neededVsRrpPct: number | null;
  /** HQ-supplied ingredients in this product vs the KPDN market price,
   *  weighted by their cost in the recipe, in %. Null if none can be compared. */
  supplyVsMarketPct: number | null;
  verdict: RaiseVerdict;
};

/**
 * Per product, all in code: margin now vs target, the price needed for the
 * target, how far that is above HQ's recommendation, and how HQ's supply
 * prices compare with the market. Verdict:
 *  - margin at or above target                      -> "no_change"
 *  - price needed is within HQ's recommendation
 *    (or there is no recommendation)                -> "room_to_raise"
 *  - price needed is above HQ's recommendation and
 *    HQ supplies cost > HQ_SUPPLY_HIGH_PCT above market -> "talk_to_hq"
 *  - price needed is above HQ's recommendation      -> "raise_carefully"
 * HQ prices are recommendations; the owner decides.
 */
export function raiseCheck(
  product: Product,
  c: ProductCosting,
  rawById: Map<string, Ingredient>,
  marketByGroup: Map<string, MarketRef>,
  targetPct: number,
  step: number = 0.1,
): RaiseCheck | null {
  if (!isFullyCosted(c)) return null;
  const margin = c.marginPct as number;
  const rrp = typeof product.hqRecommendedPrice === "number" && product.hqRecommendedPrice > 0 ? product.hqRecommendedPrice : null;
  const priceNeeded = margin >= targetPct ? null : priceForTargetMargin(c.costPerItem, targetPct, step);

  let weight = 0;
  let weighted = 0;
  for (const l of c.lines) {
    const ing = rawById.get(l.ingredientId);
    if (!ing || l.cost === null || !(l.cost > 0) || !ing.marketGroup) continue;
    const diff = hqVsMarket(ing, marketByGroup.get(ing.marketGroup));
    if (diff === null) continue;
    weight += l.cost;
    weighted += l.cost * diff;
  }
  const supplyVsMarketPct = weight > 0 ? weighted / weight : null;
  const pctVs = (a: number, b: number) => (a / b - 1) * 100;
  const neededVsRrpPct = priceNeeded !== null && rrp !== null ? pctVs(priceNeeded, rrp) : null;

  const verdict: RaiseVerdict =
    priceNeeded === null
      ? "no_change"
      : rrp === null || priceNeeded <= rrp
        ? "room_to_raise"
        : supplyVsMarketPct !== null && supplyVsMarketPct > HQ_SUPPLY_HIGH_PCT
          ? "talk_to_hq"
          : "raise_carefully";

  return {
    productId: c.productId,
    name: c.name,
    sellingPrice: c.sellingPrice,
    marginPct: margin,
    targetPct,
    priceNeeded,
    hqRecommendedPrice: rrp,
    sellingVsRrpPct: rrp !== null ? pctVs(c.sellingPrice, rrp) : null,
    neededVsRrpPct,
    supplyVsMarketPct,
    verdict,
  };
}
