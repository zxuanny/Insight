import { loadMarketData } from "@/lib/market-data";
import HomeDashboard, { type MarketMove } from "./HomeDashboard";
import { windowStartFor } from "./ui/dates";

export const metadata = {
  title: "LakuLaba — Costing & Market Prices",
  description: "See which products make money, and how ingredient prices moved this week.",
};

const WINDOW_DAYS = 30;

export default function HomePage() {
  const data = loadMarketData();
  const latest = data.latest_date ?? data.ingredients.map((i) => i.as_of ?? "").sort().at(-1) ?? null;
  const moves: MarketMove[] = data.ingredients.map((i) => ({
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
    />
  );
}
