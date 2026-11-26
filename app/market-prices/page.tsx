import { loadMarketData } from "@/lib/market-data";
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
  return <MarketPricesClient data={data} />;
}
