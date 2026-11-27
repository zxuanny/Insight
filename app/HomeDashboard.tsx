"use client";

import Link from "next/link";
import { useState } from "react";
import { costAll, isOutlier, marginSummary, marginTarget, type ProductCosting } from "@/lib/costing/calc";
import { useCostingState } from "@/lib/costing/store";
import { pct, profitText, rm } from "./products/format";
import ChangeText from "./ui/ChangeText";
import CostBar, { CostBarLegend } from "./ui/CostBar";
import FirstVisitNote from "./ui/FirstVisitNote";
import Kpi from "./ui/Kpi";
import MarginPill from "./ui/MarginPill";
import ProductIcon from "./ui/ProductIcon";
import Sparkline from "./ui/Sparkline";

export type MarketMove = {
  name: string;
  unit: string;
  price: number;
  changePct: number;
  history: { date: string; price: number }[];
};

const SHOW_PRODUCTS = 5;
const SHOW_PRICES = 6;

function shortDate(isoDay: string) {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Extra profit if every low-margin product were priced to reach exactly
 *  the target margin, for 100 of each sold. */
function upliftPer100(low: ProductCosting[], target: number): number {
  return low.reduce((sum, c) => sum + (c.costPerItem / (1 - target / 100) - c.sellingPrice) * 100, 0);
}

/** "1 product not counted" / "2 products not counted". */
function notCountedText(k: number) {
  return `${k} product${k === 1 ? "" : "s"} not counted`;
}

export default function HomeDashboard({
  moves,
  latestDate,
  windowStart,
  isSample,
}: {
  moves: MarketMove[];
  latestDate: string | null;
  windowStart: string | null;
  isSample: boolean;
}) {
  const { state } = useCostingState();
  const [showAll, setShowAll] = useState(false);

  // Market side (no browser data needed).
  const byMove = [...moves].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  const biggest = byMove.find((m) => Math.round(m.changePct * 10) !== 0) ?? null;
  const shownPrices = byMove.slice(0, SHOW_PRICES);

  if (!state) {
    return <p className="text-sm text-muted">Loading your products…</p>;
  }

  const target = marginTarget(state);
  const costings = costAll(state);
  const n = costings.length;
  // Average, highest, lowest and the headline count fully costed products
  // with a believable margin only; outliers (margin beyond ±100%, usually a
  // typing mistake) are listed as "Check these products" instead.
  const { counted, notCounted, outliers, average: avgMargin, highest, lowest } = marginSummary(costings);
  const low = costings.filter((c) => c.lowMargin && !isOutlier(c));
  // Selling below cost: said first, by name.
  const losing = counted.filter((c) => Math.round(c.grossProfit * 100) < 0).sort((a, b) => a.grossProfit - b.grossProfit);
  const fullyCosted = counted.length;
  // Products without a known margin (no price or no recipe) come first.
  const lowestFirst = [...costings].sort((a, b) => (a.marginPct ?? -Infinity) - (b.marginPct ?? -Infinity));
  const uplift = upliftPer100(low, target);
  const shownProducts = showAll ? lowestFirst : lowestFirst.slice(0, SHOW_PRODUCTS);

  const avgNote = (
    <>
      across {fullyCosted} fully costed product{fullyCosted === 1 ? "" : "s"}
      {notCounted > 0 && <> · {notCountedText(notCounted)}</>}
      {highest && (
        <>
          <br />
          Highest: {highest.name} {pct(highest.marginPct)},{" "}
          <span className="whitespace-nowrap">{profitText(highest.grossProfit)}</span>
        </>
      )}
      {outliers.length > 0 && (
        <>
          <br />
          <span className="text-loss">
            Check these products: {outliers.map((c) => c.name).join(", ")} (cost looks wrong, not counted)
          </span>
        </>
      )}
    </>
  );
  const lowNote = (
    <>
      {low.length > 0 ? low.map((c) => c.name).join(", ") : "none"}
      {lowest && (
        <>
          <br />
          Lowest: {lowest.name} {pct(lowest.marginPct)},{" "}
          <span className="whitespace-nowrap">{profitText(lowest.grossProfit)}</span>
        </>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-8">
      {/* First visit: say the products are an example, not hers. */}
      <FirstVisitNote show={n > 0 && state.products.every((p) => p.demo)} />

      {/* 1. The story in one sentence */}
      {/* The only dark block on the page. */}
      <section aria-labelledby="headline" className="rounded-lg bg-espresso px-6 py-8 text-cream sm:px-10 sm:py-10">
        {latestDate && (
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-espresso-muted">
            Ingredient prices as of {shortDate(latestDate)}
          </p>
        )}
        {n === 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              Add your first product to see what each one earns
            </h1>
            <p className="mt-4 text-lg">
              <Link href="/products" className="inline-flex min-h-10 items-center font-medium text-butter-bright underline underline-offset-4">
                Go to Products
              </Link>
            </p>
          </>
        ) : fullyCosted === 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              None of your {n} products can be costed yet
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-espresso-muted">
              Each one needs a selling price and a recipe with ingredient prices.{" "}
              <Link href="/products" className="inline-flex min-h-10 items-center font-medium text-butter-bright underline underline-offset-4">
                Go to Products
              </Link>
            </p>
          </>
        ) : losing.length > 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              {losing.length === 1 ? (
                <>
                  {losing[0].name} is losing{" "}
                  <span className="text-butter-bright">{rm(-losing[0].grossProfit)}</span> on every sale
                </>
              ) : (
                <>
                  <span className="text-butter-bright">{losing.length}</span> products are losing money on every sale
                </>
              )}
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-espresso-muted">
              {losing.length === 1 ? (
                <>
                  It costs {rm(losing[0].costPerItem)} to make and sells for {rm(losing[0].sellingPrice)}.
                </>
              ) : (
                losing.map((c, i) => (
                  <span key={c.productId}>
                    {i > 0 && " · "}
                    {c.name} loses <strong className="font-semibold text-cream">{rm(-c.grossProfit)}</strong>
                  </span>
                ))
              )}
              {low.length > losing.length && (
                <> {low.length} of your {n} products earn less than {target}% margin.</>
              )}
            </p>
          </>
        ) : low.length > 0 ? (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              <span className="text-butter-bright">{low.length}</span> of your {n} products earn less than{" "}
              {target}% margin
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-espresso-muted">
              Raising {low.length === 1 ? "its price" : "their prices"} to reach {target}% adds about{" "}
              <strong className="font-semibold text-cream">RM {Math.round(uplift).toLocaleString("en-MY")}</strong>{" "}
              profit per 100 {low.length === 1 ? "sold" : "of each sold"}.
            </p>
          </>
        ) : (
          <>
            <h1 id="headline" className="page-title max-w-3xl">
              All <span className="text-butter-bright">{fullyCosted}</span> of your costed products earn at least{" "}
              {target}% margin
            </h1>
            <p className="mt-4 text-lg text-espresso-muted">
              {lowest && <>Lowest is {lowest.name} at {pct(lowest.marginPct)}.</>}
              {notCounted > 0 && <> {notCountedText(notCounted)} (recipe or price missing).</>}
            </p>
          </>
        )}
      </section>

      {/* 2. Three numbers */}
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi
          accent="brown"
          label="Average margin"
          value={pct(avgMargin)}
          note={avgNote}
        />
        <Kpi
          accent="rise"
          label={`Products below ${target}%`}
          value={
            <>
              {low.length}
              <span className="ml-1.5 text-base font-normal text-muted">of {n}</span>
            </>
          }
          tone={low.length > 0 ? "loss" : undefined}
          note={lowNote}
        />
        <Kpi
          accent="green"
          label="Biggest price move this week"
          value={biggest ? <ChangeText pct={biggest.changePct} className="font-semibold" /> : "—"}
          note={biggest ? `${biggest.name}, now ${rm(biggest.price)} / ${biggest.unit}` : "No ingredient changed"}
        />
      </dl>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* 3. Lowest margins as bars */}
        <section className="card p-5 sm:p-6 lg:col-span-3" aria-labelledby="lowest-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="lowest-heading" className="section-title">Lowest margins</h2>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/products?tab=ai" className="text-action">Pricing advice →</Link>
              <Link href="/products" className="text-action">All products →</Link>
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">Each bar is the selling price: cost on the left, profit on the right.</p>
          <div className="mt-3">
            <CostBarLegend target={target} />
          </div>

          {n === 0 ? (
            <p className="mt-6 text-sm text-muted">No products yet.</p>
          ) : (
            <ul id="lowest-list" className="mt-5 flex flex-col gap-5">
              {shownProducts.map((c, idx) => (
                <li key={c.productId}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2.5 font-medium">
                      <ProductIcon productId={c.productId} />
                      <span>
                        {c.name}
                        {!c.hasRecipe ? (
                          <span className="tag tag-loss ml-2">No recipe yet</span>
                        ) : !c.complete ? (
                          <span className="tag tag-loss ml-2">Check recipe</span>
                        ) : (
                          isOutlier(c) && <span className="tag tag-loss ml-2">Check amounts</span>
                        )}
                      </span>
                    </span>
                    <MarginPill value={c.marginPct} target={target} />
                  </div>
                  <div className="mt-2 pl-10">
                    <CostBar
                      price={c.sellingPrice}
                      cost={c.hasRecipe ? c.costPerItem : null}
                      target={target}
                      name={c.name}
                      delay={idx * 80}
                    />
                  </div>
                  <p className="mt-1.5 pl-10 text-xs text-muted">
                    Sells at {rm(c.sellingPrice)} · costs {c.hasRecipe ? rm(c.costPerItem) : "—"} ·{" "}
                    <span className={c.hasRecipe && c.grossProfit < 0 ? "text-loss" : ""}>
                      {c.hasRecipe ? profitText(c.grossProfit) : "profit —"}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          {n > SHOW_PRODUCTS && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              aria-controls="lowest-list"
              className="text-action mt-5"
            >
              {showAll ? `Show lowest ${SHOW_PRODUCTS} only` : `Show all ${n} products`}
            </button>
          )}
        </section>

        {/* 4. Ingredient prices */}
        <section className="card p-5 sm:p-6 lg:col-span-2" aria-labelledby="prices-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="prices-heading" className="section-title">Ingredient prices this week</h2>
            <Link href="/market-prices" className="text-action">Market Prices →</Link>
          </div>
          <p className="mt-1 text-sm text-muted">
            National shop prices, biggest moves first.{isSample && " Sample data only."}
          </p>
          <ul className="mt-4 flex flex-col">
            {shownPrices.map((m) => (
              <li key={m.name} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-muted">
                    {rm(m.price)} / {m.unit}
                  </p>
                </div>
                <Sparkline
                  history={m.history}
                  windowStart={windowStart ?? undefined}
                  windowEnd={latestDate ?? undefined}
                  width={72}
                  height={26}
                  trendPct={m.changePct}
                  label={`${m.name}, last 30 days: from RM ${m.history[0]?.price.toFixed(2)} to RM ${m.history.at(-1)?.price.toFixed(2)}`}
                />
                <ChangeText pct={m.changePct} className="w-20 text-right text-sm" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
