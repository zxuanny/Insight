import { loadMarketData, loadMarketRefs, isMonthly } from "@/lib/market-data";
import ReportsClient, { type MarketRow } from "./ReportsClient";

export const metadata = {
  title: "Reports — LakuLaba",
  description: "Printable profitability report and CSV exports",
};

export default function ReportsPage() {
  const data = loadMarketData();
  const { refs, source } = loadMarketRefs(data);
  const row = (kind: MarketRow["kind"]) => (i: (typeof data.ingredients)[number]): MarketRow => ({
    kind,
    group: kind === "ingredient" ? ((i as { group?: string }).group ?? null) : null,
    name: i.name,
    unit: i.unit,
    price: i.latest_price,
    asOf: i.as_of ?? null,
    changePct: isMonthly(i) ? null : i.change_pct,
    change30Pct: i.change_30d_pct ?? null,
    monthly: isMonthly(i),
  });
  const marketRows = [...data.ingredients.map(row("ingredient")), ...(data.selling_prices ?? []).map(row("selling"))];
  return <ReportsClient markets={refs} marketSource={source} marketRows={marketRows} />;
}
