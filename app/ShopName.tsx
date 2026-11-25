"use client";

import { useCostingState } from "@/lib/costing/store";

const DEMO_SHOP = "Kedai Roti Kak Aina";

/** Shop name in the top bar. Shown only while the demo bakery is loaded, so a
 *  real shop's data is never labelled with the demo name. */
export default function ShopName() {
  const { state } = useCostingState();
  const isDemo = !!state && (state.products.some((p) => p.demo) || state.ingredients.some((i) => i.demo));
  if (!isDemo) return null;
  return (
    <span className="flex items-center gap-2 rounded-full border border-line bg-cream px-3 py-1 text-sm">
      <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-butter" />
      <span lang="ms">{DEMO_SHOP}</span>
    </span>
  );
}
