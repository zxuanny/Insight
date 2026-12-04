import { loadMarketData, loadMarketRefs } from "@/lib/market-data";
import MarketPricesClient from "./MarketPricesClient";

export type {
  DroppedGroup,
  HistoryPoint,
  Ingredient,
  MarketPricesData,
} from "@/lib/market-data";

export const metadata = {
  title: "Market Prices — LakuLaba",
  description: "Daily retail prices of common F&B ingredients in Malaysia",
};

export default function MarketPricesPage() {
  const data = loadMarketData();
  // The same KPDN refs the Menu Costing page uses (empty for sample price data).
  const { refs } = loadMarketRefs(data);
  return <MarketPricesClient data={data} markets={refs} />;
}
