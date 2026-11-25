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

/** Products below this gross margin are highlighted. */
export const LOW_MARGIN_PCT = 30;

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
  error?: string;
};

export type ProductCosting = {
  productId: string;
  name: string;
  sellingPrice: number;
  batchYield: number;
  batchCost: number;
  costPerItem: number;
  grossProfit: number;
  /** Null when the selling price is 0. */
  marginPct: number | null;
  lines: LineCosting[];
  /** False when at least one recipe line could not be costed. */
  complete: boolean;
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
  if (!ing) return { ...base, cost: null, error: "Ingredient no longer exists" };
  if (!(line.quantity >= 0)) return { ...base, cost: null, error: "Quantity must be 0 or more" };
  const perBase = pricePerBaseUnit(ing);
  if (perBase === null) return { ...base, cost: null, error: "Ingredient pack size must be above 0" };
  const qtyInPackUnit = convert(line.quantity, line.unit, ing.packUnit);
  if (qtyInPackUnit === null) {
    return { ...base, cost: null, error: `Can't convert ${line.unit} to ${ing.packUnit}` };
  }
  const qtyBase = line.quantity * UNIT_INFO[line.unit].toBase;
  return { ...base, cost: qtyBase * perBase };
}

export function marginPct(sellingPrice: number, cost: number): number | null {
  return sellingPrice > 0 ? ((sellingPrice - cost) / sellingPrice) * 100 : null;
}

export function costProduct(product: Product, ingredientsById: Map<string, Ingredient>): ProductCosting {
  const lines = product.recipe.map((l) => lineCost(l, ingredientsById.get(l.ingredientId)));
  const batchCost = lines.reduce((sum, l) => sum + (l.cost ?? 0), 0);
  const yieldN = product.batchYield > 0 ? product.batchYield : 1;
  const costPerItem = batchCost / yieldN;
  const margin = marginPct(product.sellingPrice, costPerItem);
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
    complete: lines.every((l) => l.cost !== null),
    lowMargin: margin !== null && margin < LOW_MARGIN_PCT,
  };
}

export function indexIngredients(ingredients: Ingredient[]): Map<string, Ingredient> {
  return new Map(ingredients.map((i) => [i.id, i]));
}

export function costAll(state: CostingState): ProductCosting[] {
  const byId = indexIngredients(state.ingredients);
  return state.products.map((p) => costProduct(p, byId));
}

/** True when the product has at least one recipe line, every line could be
 *  costed and it has a selling price, so its margin can be trusted. */
export function isFullyCosted(c: ProductCosting): boolean {
  return c.lines.length > 0 && c.complete && c.marginPct !== null;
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

/** What happens if the product's most expensive ingredient (packaging
 *  excluded) is cut by `cutPct` percent. Null if no ingredient line can be
 *  costed. */
export function costCut(c: ProductCosting, cutPct = 10): CostCut | null {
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

/** Lowest selling price (rounded up to the next RM 0.10) that reaches the
 *  target gross margin. Null if the target is not below 100%. */
export function priceForTargetMargin(costPerItem: number, targetPct: number): number | null {
  if (!(targetPct < 100) || !(costPerItem >= 0)) return null;
  const exact = costPerItem / (1 - targetPct / 100);
  // Round up in sen to avoid floating-point noise such as 2.3000000004 -> 2.40.
  return Math.ceil(Math.round(exact * 10000) / 1000) / 10;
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
  const changed = state.ingredients.map((i) =>
    i.id === ingredientId ? { ...i, purchasePrice: i.purchasePrice * (1 + pct / 100) } : i,
  );
  const before = indexIngredients(state.ingredients);
  const after = indexIngredients(changed);
  return state.products
    .filter((p) => p.recipe.some((l) => l.ingredientId === ingredientId))
    .map((p) => {
      const b = costProduct(p, before);
      const a = costProduct(p, after);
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

/** Make a what-if change permanent: the ingredient's saved purchase price is
 *  changed by `pct` percent, rounded to the sen. */
export function applyPriceChange(state: CostingState, ingredientId: string, pct: number): CostingState {
  return {
    ...state,
    ingredients: state.ingredients.map((i) =>
      i.id === ingredientId
        ? { ...i, purchasePrice: Math.round(changedPrice(i.purchasePrice, pct) * 100) / 100, demo: undefined }
        : i,
    ),
  };
}

// ---------------------------------------------------------------------------
// Market prices
// ---------------------------------------------------------------------------

/** Parse a PriceCatcher unit label such as "227g", "1kg", "30 biji",
 *  "1 liter" into a pack size and unit. Null if not convertible. */
export function parsePackLabel(label: string): { size: number; unit: Unit } | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([a-z]+)\s*$/i.exec(label);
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
