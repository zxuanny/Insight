import { isMonthly, loadMarketData, loadMarketRefs } from "@/lib/market-data";
import HomeDashboard, { type MarketMove } from "./HomeDashboard";
import { windowStartFor } from "./ui/dates";

export const metadata = {
  title: "LakuLaba — Costing & Market Prices",
  description: "See which products make money, and how ingredient prices moved this week.",
};

const WINDOW_DAYS = 30;

export default function HomePage() {
  const data = loadMarketData();
  // Newest survey day among the prices shown here (each item's own as_of).
  const latest =
    data.ingredients
      .filter((i) => !isMonthly(i))
      .map((i) => i.as_of ?? "")
      .filter(Boolean)
      .sort()
      .at(-1) ??
    data.latest_date ??
    null;
  // "This week" view: monthly-surveyed items (fresh milk) have no weekly
  // change and live on Market Prices only.
  const moves: MarketMove[] = data.ingredients.filter((i) => !isMonthly(i)).map((i) => ({
    name: i.name,
    unit: i.unit,
    price: i.latest_price,
    changePct: i.change_pct,
    history: i.history,
  }));
  return (
    <HomeDashboard
      moves={moves}
      latestDate={latest}
      windowStart={latest ? windowStartFor(latest, WINDOW_DAYS) : null}
      isSample={data.source.includes("SAMPLE")}
      markets={loadMarketRefs(data).refs}
    />
  );
}
