/** Search, sort and filter for the ingredient cards, and their URL form. */
import type { Ingredient } from "@/lib/market-data";
import { MARKET_SEARCH_WORDS } from "@/lib/market-names";
import { cardNumbers, frequencyOf, isMonthly, type Frequency } from "./series";

export const SORTS = ["default", "name", "price-desc", "price-asc", "rise", "drop", "change30", "recent"] as const;
export type Sort = (typeof SORTS)[number];

export const FILTERS = ["all", "daily", "weekly", "monthly"] as const;
export type Filter = "all" | Frequency;

export type View = { q: string; sort: Sort; updated: Filter; state: string };

export function parseView(params: { get(name: string): string | null }, states: readonly string[]): View {
  const sort = params.get("sort") as Sort;
  const updated = params.get("updated") as Filter;
  const state = params.get("state") ?? "";
  return {
    q: (params.get("q") ?? "").slice(0, 80),
    sort: SORTS.includes(sort) ? sort : "default",
    updated: FILTERS.includes(updated) ? updated : "all",
    state: states.includes(state) ? state : "Malaysia",
  };
}

/** Query string without "?"; defaults are left out. */
export function viewQuery(v: View): string {
  const p = new URLSearchParams();
  if (v.q) p.set("q", v.q);
  if (v.sort !== "default") p.set("sort", v.sort);
  if (v.updated !== "all") p.set("updated", v.updated);
  if (v.state !== "Malaysia") p.set("state", v.state);
  return p.toString();
}

/** Lower case without accents. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Every typed word must appear in the English name, the BM / everyday words
 *  or a PriceCatcher item name. */
export function matchesSearch(ing: Ingredient, q: string): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = fold([ing.name, ...(MARKET_SEARCH_WORDS[ing.group ?? ""] ?? []), ...(ing.pricecatcher_items ?? [])].join(" | "));
  return words.every((w) => text.includes(w));
}

export function selectIngredients(all: Ingredient[], v: View): Ingredient[] {
  const found = all.filter((i) => (v.updated === "all" || frequencyOf(i) === v.updated) && matchesSearch(i, v.q));
  if (v.sort === "default") return found;
  // The value to order by, ascending. Null = nothing to compare: goes last.
  const key = (i: Ingredient): number | null => {
    const n = cardNumbers(i, v.state);
    switch (v.sort) {
      case "price-desc":
        return -n.price;
      case "price-asc":
        return n.price;
      // Monthly items have no weekly change.
      case "rise":
        return isMonthly(i) || n.week === null ? null : -n.week;
      case "drop":
        return isMonthly(i) || n.week === null ? null : n.week;
      // Size of the move either way. Monthly cards cover 90 days, so they go last.
      case "change30":
        return isMonthly(i) || n.since === null ? null : -Math.abs(n.since);
      case "recent":
        return n.last ? -Date.parse(`${n.last.date}T00:00:00Z`) : null;
      default:
        return 0;
    }
  };
  return found
    .map((ing) => ({ ing, k: key(ing) }))
    .sort((a, b) => {
      if (a.k === null || b.k === null) {
        if (a.k !== b.k) return a.k === null ? 1 : -1;
      } else if (a.k !== b.k) return a.k - b.k;
      return a.ing.name.localeCompare(b.ing.name);
    })
    .map((x) => x.ing);
}
