"use client";

import { useCostingState } from "@/lib/costing/store";

const DEMO_SHOP = "Restoran Selera Kak Aina";

/** Shop name chip (amber dot). The name from Settings wins; otherwise it is
 *  shown only while the sample restaurant is loaded, so a real shop's data is
 *  never labelled with the demo name. */
export default function ShopName() {
  const { state } = useCostingState();
  if (!state) return null;
  const own = state.shopName?.trim();
  const isDemo = state.products.some((p) => p.demo) || state.ingredients.some((i) => i.demo);
  const name = own || (isDemo ? DEMO_SHOP : "");
  if (!name) return null;
  return (
    <span className="flex w-fit max-w-full items-center gap-2 rounded-full border border-line-strong bg-cream px-3 py-1.5 text-[13.5px] font-medium text-ink">
      <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full bg-butter" />
      <span className="truncate" lang={own ? undefined : "ms"} title={name}>
        {name}
      </span>
    </span>
  );
}
