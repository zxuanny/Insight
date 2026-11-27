import { parsePackLabel } from "@/lib/costing/calc";
import type { MarketRef } from "@/lib/costing/types";
import { isMonthly, loadMarketData } from "@/lib/market-data";
import ProductsClient from "./ProductsClient";

export const metadata = {
  title: "Products & Costing — LakuLaba",
  description: "Cost per item, gross margin and profit advice for your bakery menu",
};

function marketRefs(): { refs: MarketRef[]; source: string } {
  const data = loadMarketData();
  const isSample = data.source.includes("SAMPLE");
  const refs = isSample
    ? []
    : data.ingredients
        .filter((i) => i.group)
        .map((i) => {
          const pack = parsePackLabel(i.unit);
          return {
            group: i.group as string,
            name: i.name,
            unitLabel: i.unit,
            packSize: pack?.size ?? null,
            packUnit: pack?.unit ?? null,
            price: i.latest_price,
            asOf: i.as_of ?? null,
            // Monthly items' change spans about a month, not a week.
            changePct: isMonthly(i) ? null : i.change_pct,
          };
        });
  return { refs, source: data.source };
}

export default function ProductsPage() {
  const { refs, source } = marketRefs();
  return <ProductsClient markets={refs} marketSource={source} />;
}
