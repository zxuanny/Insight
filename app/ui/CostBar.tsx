"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import type { CSSProperties } from "react";

const rm = (n: number) => `RM ${n.toFixed(2)}`;

/**
 * One bar = the selling price. Light tan part = cost per item, the rest =
 * profit (green if healthy, orange-red if the margin is below target). A thin
 * mark shows where cost would have to stop to reach the `target` margin.
 * `cost` null (no recipe yet) draws an empty grey bar.
 *
 * Grows in on first render (`delay` staggers rows). Hover, tap or keyboard
 * focus shows a tooltip with the figures; the same figures are its label for
 * screen readers.
 */
export default function CostBar({
  price,
  cost,
  target,
  name,
  height = "h-3",
  showMark = true,
  delay = 0,
}: {
  price: number;
  /** Cost per item; null when the product has no recipe yet. */
  cost: number | null;
  /** Healthy margin target in % (marginTarget(state)). */
  target: number;
  /** Product name, read out before the figures. */
  name?: string;
  height?: string;
  showMark?: boolean;
  delay?: number;
}) {
  const { t } = useI18n();
  if (!(price > 0) || cost === null) {
    return (
      <div
        className={`${height} w-full rounded-full bg-line`}
        role="img"
        aria-label={`${name ? `${name}: ` : ""}${cost === null ? t("bar.noRecipe") : t("bar.noPrice")}`}
      />
    );
  }
  const costShare = Math.min(Math.max(cost / price, 0), 1);
  const profitShare = 1 - costShare;
  const loss = cost > price;
  const profit = price - cost;
  const margin = (profit / price) * 100;
  const healthy = margin >= target;
  const label =
    `${name ? `${name}: ` : ""}` +
    (loss
      ? t("bar.ariaLoss", { price: rm(price), cost: rm(cost), loss: rm(-profit), margin: margin.toFixed(1) })
      : t("bar.aria", { price: rm(price), cost: rm(cost), profit: rm(profit), margin: margin.toFixed(1) }));

  return (
    <div
      className={`group relative ${height} w-full cursor-default rounded-full`}
      tabIndex={0}
      role="img"
      aria-label={label}
    >
      <div
        className={`anim-grow flex h-full w-full overflow-hidden rounded-full bg-line ring-1 ring-inset ring-black/5 ${
          loss ? "ring-2 ring-loss ring-offset-1" : ""
        }`}
        style={{ "--delay": `${delay}ms` } as CSSProperties}
      >
        <div className={loss ? "bg-rise" : "bg-tan"} style={{ width: `${costShare * 100}%` }} />
        {profitShare > 0 && (
          <div
            className={`${healthy ? "bg-gain" : "bg-rise"} border-l-2 border-surface`}
            style={{ width: `${profitShare * 100}%` }}
          />
        )}
      </div>
      {showMark && (
        <div
          aria-hidden="true"
          className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink/70"
          style={{ left: `calc(${100 - target}% - 1px)` }}
        />
      )}
      <div
        aria-hidden="true"
        className="tip bottom-full left-1/2 mb-2.5 -translate-x-1/2 opacity-0 group-hover:opacity-100 group-focus:opacity-100"
      >
        <span className="block">
          {t("bar.sells")} <b className="font-semibold">{rm(price)}</b> · {t("bar.cost")} <b className="font-semibold">{rm(cost)}</b>
        </span>
        <span className="block">
          {loss ? t("bar.loss") : t("bar.profit")} <b className="font-semibold">{rm(Math.abs(profit))}</b> · {t("bar.margin")}{" "}
          <b className={`font-semibold ${healthy ? "text-[#8fd3a8]" : "text-[#f7a98a]"}`}>{margin.toFixed(1)}%</b>
        </span>
      </div>
    </div>
  );
}

export function CostBarLegend({ target }: { target: number }) {
  const { t } = useI18n();
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-label={t("legend.label")}>
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-sm bg-tan ring-1 ring-inset ring-black/10" /> {t("bar.cost")}
      </li>
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-sm bg-gain" /> {t("bar.profit")}
      </li>
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rise" /> {t("legend.below", { target })}
      </li>
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-3 w-0.5 rounded bg-ink/70" /> {t("legend.mark", { target })}
      </li>
    </ul>
  );
}
