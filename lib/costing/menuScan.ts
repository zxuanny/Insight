import { convert, costProduct, indexIngredients, type ProductCosting } from "./calc";
import type { Category, Ingredient, MarketRef, Product, Unit } from "./types";

/**
 * Menu scan: the owner uploads a menu (PDF or photo), /api/menu-scan asks the
 * AI to read the items and guess each item's ingredients for one serving,
 * and this file prices those ingredients in code:
 *   1. the owner's own ingredient with the same name or KPDN group ("yours"),
 *   2. else the KPDN market price of the matching group ("kpdn"),
 *   3. else the AI's estimated shop price for a common pack ("estimate").
 * Quantities are always the AI's guess; prices never are when KPDN or the
 * owner has one.
 */

/** The AI's guess of a typical retail pack, used when no better price exists. */
export type PackEstimate = { price: number; packSize: number; packUnit: Unit };

export type ScannedLine = {
  name: string;
  /** For one serving. */
  quantity: number;
  unit: Unit;
  /** `group` of a KPDN item in data/market_prices.json, or null. */
  marketGroup: string | null;
  estimate: PackEstimate | null;
};

export type ScannedItem = {
  name: string;
  category: Category;
  /** Price printed on the menu, or null if none was found. */
  sellingPrice: number | null;
  lines: ScannedLine[];
};

export type MenuScanErrorCode =
  | "missing_key"
  | "bad_request"
  | "too_large"
  | "unsupported"
  | "no_items"
  | "rate_limit"
  | "timeout"
  | "provider_error"
  | "network"
  | "bad_response";

export type MenuScanResponse =
  | { ok: true; items: ScannedItem[]; modelName: string }
  | { ok: false; error: MenuScanErrorCode; message: string };

/** Largest file the route accepts (Vercel functions take up to 4.5 MB). */
export const MENU_SCAN_MAX_BYTES = 4 * 1024 * 1024;
export const MENU_SCAN_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

export type PriceSource = "yours" | "kpdn" | "estimate" | "none";

/** An item as the owner left it on the review screen. */
export type ReviewItem = ScannedItem & { include: boolean; priceText: string };

export type PlannedLine = { line: ScannedLine; source: PriceSource; ingredientId: string | null };

export type ImportPlan = {
  /** New ingredients to create, with temporary ids ("new:...") until saved. */
  newIngredients: Ingredient[];
  items: { item: ReviewItem; lines: PlannedLine[]; product: Omit<Product, "id">; costing: ProductCosting }[];
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const fits = (unit: Unit, packUnit: Unit) => convert(1, unit, packUnit) !== null;

/** Parse a typed price; null if it is not a number above 0. */
export function parsePrice(text: string): number | null {
  const n = Number(text.replace(/^\s*rm\s*/i, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/**
 * Work out which ingredients to reuse or create, and what each item costs.
 * `existing` are the owner's ingredients as costing sees them (franchise HQ
 * prices already applied). New ingredients are shared between items, so
 * "Telur" used by three dishes is created once.
 */
export function planImport(items: ReviewItem[], existing: Ingredient[], markets: MarketRef[], targetPct: number): ImportPlan {
  const byGroup = new Map(markets.map((m) => [m.group, m]));
  const created = new Map<string, Ingredient>();

  function resolve(line: ScannedLine): PlannedLine {
    const own =
      existing.find((i) => !i.isPackaging && norm(i.name) === norm(line.name) && fits(line.unit, i.packUnit)) ??
      (line.marketGroup
        ? existing.find((i) => i.marketGroup === line.marketGroup && fits(line.unit, i.packUnit))
        : undefined);
    if (own) return { line, source: "yours", ingredientId: own.id };

    const ref = line.marketGroup ? byGroup.get(line.marketGroup) : undefined;
    const kpdn = ref && ref.packSize !== null && ref.packUnit !== null && fits(line.unit, ref.packUnit) ? ref : null;
    const source: PriceSource = kpdn ? "kpdn" : line.estimate && fits(line.unit, line.estimate.packUnit) ? "estimate" : "none";
    if (source === "none") return { line, source, ingredientId: null };

    const key = source === "kpdn" ? `kpdn:${kpdn!.group}` : `est:${norm(line.name)}:${line.estimate!.packUnit}`;
    let ing = created.get(key);
    if (!ing) {
      ing =
        source === "kpdn"
          ? {
              id: `new:${key}`,
              name: line.name,
              purchasePrice: kpdn!.price,
              packSize: kpdn!.packSize!,
              packUnit: kpdn!.packUnit!,
              marketGroup: kpdn!.group,
            }
          : {
              id: `new:${key}`,
              name: line.name,
              purchasePrice: line.estimate!.price,
              packSize: line.estimate!.packSize,
              packUnit: line.estimate!.packUnit,
            };
      created.set(key, ing);
    }
    return { line, source, ingredientId: ing.id };
  }

  const planned = items.map((item) => {
    const lines = item.lines.map(resolve);
    const product: Omit<Product, "id"> = {
      name: item.name.trim(),
      sellingPrice: parsePrice(item.priceText) ?? 0,
      batchYield: 1,
      category: item.category,
      recipe: lines
        .filter((l) => l.ingredientId !== null)
        .map((l) => ({ ingredientId: l.ingredientId!, quantity: l.line.quantity, unit: l.line.unit })),
    };
    return { item, lines, product };
  });

  const newIngredients = [...created.values()];
  const index = indexIngredients([...existing, ...newIngredients]);
  return {
    newIngredients,
    items: planned.map((p) => ({ ...p, costing: costProduct({ ...p.product, id: "preview" }, index, targetPct) })),
  };
}
