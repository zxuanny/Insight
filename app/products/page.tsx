import { Suspense } from "react";
import { loadMarketRefs } from "@/lib/market-data";
import ProductsClient from "./ProductsClient";

export const metadata = {
  title: "Products & Costing — LakuLaba",
  description: "Cost per item, gross margin and profit advice for your restaurant menu",
};

export default function ProductsPage() {
  const { refs, source } = loadMarketRefs();
  return (
    <Suspense fallback={null}>
      <ProductsClient markets={refs} marketSource={source} />
    </Suspense>
  );
}
