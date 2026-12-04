/** Units a user can buy or use an ingredient in. */
export const UNITS = ["g", "kg", "ml", "l", "biji", "pcs"] as const;
export type Unit = (typeof UNITS)[number];

export type Ingredient = {
  id: string;
  name: string;
  /** Price paid for one pack, in RM. */
  purchasePrice: number;
  /** Size of one pack, in packUnit (e.g. 227 g, 1 kg, 30 biji, 100 pcs). */
  packSize: number;
  packUnit: Unit;
  /** Packaging (box, bag, cup) is costed like any other ingredient. */
  isPackaging?: boolean;
  /** `group` of a matching ingredient in data/market_prices.json, if any. */
  marketGroup?: string;
  /** Franchise outlets: what HQ (the franchisor) charges for the same pack, in
   *  RM. When set in franchise mode it is the outlet's cost instead of
   *  purchasePrice. Ignored in SME mode. */
  hqSupplyPrice?: number;
  /** True while the row is untouched demo data. */
  demo?: boolean;
};

export type RecipeLine = {
  ingredientId: string;
  quantity: number;
  unit: Unit;
};

/** Menu section a product belongs to (Menu Costing filters by it):
 *  Rice Dishes, Noodles, Lauk & Sides, Drinks, Other. */
export const CATEGORIES = ["rice", "noodles", "sides", "drinks", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
/** Categories saved by earlier versions; mapped to "other" when loaded. */
export const LEGACY_CATEGORIES = ["bakery"] as const;

export type Product = {
  id: string;
  name: string;
  /** Selling price of one item, in RM. */
  sellingPrice: number;
  /** Number of items one batch of the recipe makes. */
  batchYield: number;
  /** Quantities for one batch. */
  recipe: RecipeLine[];
  /** Franchise outlets: HQ's recommended selling price (RRP), in RM. A
   *  recommendation only; shown and compared, never enforced. */
  hqRecommendedPrice?: number;
  /** Optional: about how many the shop sells per week (the owner's own
   *  estimate, never invented). Only used for monthly profit estimates. */
  weeklySales?: number;
  /** Missing = "other". */
  category?: Category;
  demo?: boolean;
};

/** "sme": independent shop (compare with KPDN market prices). "franchise":
 *  franchise outlet (also HQ supply prices and HQ recommended prices). */
export type BusinessType = "sme" | "franchise";

export type CostingState = {
  version: 1;
  ingredients: Ingredient[];
  products: Product[];
  /** Healthy margin target in %, set on /products. Missing = default (65). */
  targetMarginPct?: number;
  /** Missing = not chosen yet (treated as "sme"). */
  businessType?: BusinessType;
  /** Settings page: shop details (all optional, all kept when data is reset). */
  shopName?: string;
  address?: string;
  openingHours?: string;
  /** A product more than this many percentage points below the margin
   *  target is "High" priority, otherwise "Medium". Missing = 5. */
  warnPoints?: number;
  /** Suggested prices round up to the next RM 0.10 or RM 0.50. Missing = 0.1. */
  roundingStep?: RoundingStep;
  pricingStrategy?: PricingStrategy;
  /** Business phone, opening hours (structured) and the owner's profile. */
  phone?: string;
  bizHours?: BizHours;
  profile?: Profile;
  notify?: NotifyPrefs;
};

export type RoundingStep = 0.1 | 0.5;

/** How suggested prices are worked out (Settings > Profit preferences):
 *  "target"  the lowest price, rounded up to 10 sen, that reaches the target;
 *  "round"   the same, rounded up to the next RM 0.50;
 *  "cushion" aim 5 points above the target, so small cost rises do not push
 *            the product below it. */
export type PricingStrategy = "target" | "round" | "cushion";

/** The owner's own details (demo sign-in has no real account). */
export type Profile = { name: string; email: string; title: string; phone: string };

/** Opening hours: HH:MM times and the days of the week (Monday first). */
export type BizHours = { open: string; close: string; days: boolean[] };

/** In-app alerts the owner can switch on or off. */
export type NotifyPrefs = { lowMargin?: boolean; ingCost?: boolean; belowTarget?: boolean; reminder?: boolean };

/** A market price from data/market_prices.json, reduced to what costing needs. */
export type MarketRef = {
  group: string;
  name: string;
  /** Unit label from PriceCatcher, e.g. "227g", "30 biji". */
  unitLabel: string;
  /** Parsed pack, or null if the label can't be converted (then no button). */
  packSize: number | null;
  packUnit: Unit | null;
  price: number;
  asOf: string | null;
  /** Change vs about a week earlier; null for monthly-surveyed items. */
  changePct: number | null;
};
