import { readFileSync } from "fs";
import { join } from "path";

/** Shape of data/market_prices.json, written by scripts/update_prices.py. */

export type HistoryPoint = { date: string; price: number };

export type Ingredient = {
  name: string;
  unit: string;
  group?: string;
  item_codes?: number[];
  pricecatcher_items?: string[];
  /** Nationwide survey days inside the history window. */
  survey_days?: number;
  /** Date of the survey day latest_price comes from (YYYY-MM-DD). */
  as_of?: string;
  latest_price: number;
  previous_price: number;
  previous_date?: string;
  change_pct: number;
  /** Null when the data does not reach back 30 days. */
  price_30d?: number | null;
  price_30d_date?: string | null;
  change_30d_pct?: number | null;
  history: HistoryPoint[];
  by_state: Record<string, number>;
  /** Each state's median per survey day, aligned with `history` (null where
   *  that state had no rows that day). Missing in files written before it
   *  was added. */
  by_state_history?: Record<string, (number | null)[]>;
};

export type DroppedGroup = {
  group: string;
  name: string;
  item_codes: number[];
  reason: string;
};

export type MarketPricesData = {
  updated_at: string;
  source: string;
  data_months?: string[];
  latest_date?: string;
  ingredients: Ingredient[];
  dropped_ingredients?: DroppedGroup[];
  /** Ready drinks/food at restaurant premises; same shape as ingredients. */
  selling_prices?: Ingredient[];
  dropped_selling_prices?: DroppedGroup[];
  /** Restaurant ready-food rows found in the loaded PriceCatcher months. */
  selling_prices_restaurant_rows?: number;
};

/** Server-only: reads data/market_prices.json at build/request time. */
export function loadMarketData(): MarketPricesData {
  const filePath = join(process.cwd(), "data", "market_prices.json");
  return JSON.parse(readFileSync(filePath, "utf-8"));
}
