"use client";

import { useState, type CSSProperties } from "react";
import type { ProductCosting } from "@/lib/costing/calc";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { lineErrorText, rm } from "./format";

// Ingredients in warm bakery tones, packaging in neutral greys. `fg` is the
// label colour that stays readable on that fill.
const FOOD = [
  { bg: "#8A4B23", fg: "#fff" },
  { bg: "#E9B949", fg: "#2B1D14" },
  { bg: "#C27A40", fg: "#fff" },
  { bg: "#5E3317", fg: "#fff" },
  { bg: "#F1D592", fg: "#2B1D14" },
  { bg: "#A8693B", fg: "#fff" },
  { bg: "#D9AE7A", fg: "#2B1D14" },
  { bg: "#7A5A3C", fg: "#fff" },
];
const PACK = [
  { bg: "#9A9084", fg: "#fff" },
  { bg: "#C9C0B3", fg: "#2B1D14" },
  { bg: "#6F665C", fg: "#fff" },
];
const LABEL_MIN_SHARE = 0.12;

/** Stacked bar of where one item's cost goes, with a key below. The bar grows
 *  in and its segments fade in one after another; hover, tap or focus a
 *  segment to see that ingredient's cost per item and share. */
export default function CostBreakdown({ c, table = true }: { c: ProductCosting; table?: boolean }) {
  const { t } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const nameOf = (l: { error?: { code: string }; ingredientName: string }) =>
    l.error?.code === "deleted" ? t("line.deleted") : l.ingredientName;
  let food = 0;
  let pack = 0;
  const rows = c.lines
    .map((l, i) => ({ ...l, key: i }))
    .sort((a, b) => (b.cost ?? -1) - (a.cost ?? -1))
    .map((l) => {
      const color = l.cost === null ? null : l.isPackaging ? PACK[pack++ % PACK.length] : FOOD[food++ % FOOD.length];
      const share = l.cost !== null && c.batchCost > 0 ? l.cost / c.batchCost : 0;
      return { ...l, color, share };
    });
  const segments = rows.filter((r) => r.color && r.share > 0);
  // Left edge of each segment, for placing its tooltip.
  const starts = segments.map((_, i) => segments.slice(0, i).reduce((s, x) => s + x.share, 0));
  const tipFor = active === null ? null : segments.findIndex((s) => s.key === active);

  if (!c.hasRecipe) {
    return <p className="text-sm text-muted">{t("cb.noRecipe")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className={`text-sm text-muted ${table ? "" : "hidden"}`}>
        {t("cb.summary", { yield: c.batchYield, batch: rm(c.batchCost) })}{" "}
        <span className="font-semibold text-ink">{rm(c.costPerItem)}</span>
      </p>

      {segments.length > 0 && (
        <div className="relative">
          <div
            className="anim-grow flex h-9 w-full overflow-hidden rounded-md"
            role="group"
            aria-label={t("cb.splitAria")}
            onMouseLeave={() => setActive(null)}
          >
            {segments.map((s, i) => (
              <div
                key={s.key}
                tabIndex={0}
                role="img"
                aria-label={t("cb.segAria", { name: `${nameOf(s)}${s.isPackaging ? t("cb.packagingParen") : ""}`, cost: rm((s.cost as number) / c.batchYield), share: Math.round(s.share * 100) })}
                className={`seg anim-fade flex min-w-0 cursor-default items-center justify-center border-r-2 border-surface px-1 text-xs font-medium transition-[filter] last:border-r-0 ${
                  active !== null && active !== s.key ? "brightness-[0.85] saturate-50" : ""
                }`}
                style={
                  {
                    width: `${s.share * 100}%`,
                    background: s.color!.bg,
                    color: s.color!.fg,
                    "--delay": `${150 + i * 70}ms`,
                  } as CSSProperties
                }
                onMouseEnter={() => setActive(s.key)}
                onFocus={() => setActive(s.key)}
                onBlur={() => setActive(null)}
                onClick={() => setActive((a) => (a === s.key ? null : s.key))}
              >
                {s.share >= LABEL_MIN_SHARE && (
                  <span className="truncate" aria-hidden="true">
                    {nameOf(s)} {Math.round(s.share * 100)}%
                  </span>
                )}
              </div>
            ))}
          </div>
          {tipFor !== null && tipFor >= 0 && (
            <div
              aria-hidden="true"
              className="tip bottom-full mb-2 -translate-x-1/2"
              style={{
                // Centre over the segment, kept inside the bar's width.
                left: `${Math.min(Math.max((starts[tipFor] + segments[tipFor].share / 2) * 100, 14), 86)}%`,
              }}
            >
              <b className="font-semibold">{nameOf(segments[tipFor])}</b>
              {segments[tipFor].isPackaging && t("cb.packagingParen")}
              <span className="block">
                {t("cb.tip", {
                  cost: rm((segments[tipFor].cost as number) / c.batchYield),
                  share: Math.round(segments[tipFor].share * 100),
                })}
              </span>
            </div>
          )}
        </div>
      )}

      {table ? (
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th scope="col" className="pb-1.5 font-medium">{t("cb.ingredient")}</th>
            <th scope="col" className="hidden pb-1.5 font-medium sm:table-cell">{t("cb.used")}</th>
            <th scope="col" className="hidden pb-1.5 text-right font-medium sm:table-cell">{t("cb.batchCost")}</th>
            <th scope="col" className="pb-1.5 text-right font-medium">{t("cb.perItem")}</th>
            <th scope="col" className="pb-1.5 text-right font-medium">{t("cb.share")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.key} className="border-t border-line">
              <td className="py-1.5 pr-3">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 shrink-0 rounded-sm"
                    style={{ background: l.color?.bg ?? "transparent", border: l.color ? undefined : "1px dashed #b03a2e" }}
                  />
                  <span>
                    {nameOf(l)}
                    {l.isPackaging && <span className="text-muted">{t("cb.packagingParen")}</span>}
                  </span>
                </span>
              </td>
              <td className="hidden py-1.5 pr-3 text-muted sm:table-cell">
                {l.quantity} {l.unit}
              </td>
              <td className="hidden py-1.5 pr-3 text-right sm:table-cell">
                {l.cost === null ? <span className="text-loss">{l.error && lineErrorText(l.error, t)}</span> : rm(l.cost)}
              </td>
              <td className="py-1.5 pr-3 text-right">{l.cost === null ? <span className="text-loss sm:hidden">{l.error && lineErrorText(l.error, t)}</span> : rm(l.cost / c.batchYield)}</td>
              <td className="py-1.5 text-right font-medium">{l.cost === null ? "" : `${Math.round(l.share * 100)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      ) : (
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
        {segments.map((l) => (
          <li key={l.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: l.color!.bg }} />
            {nameOf(l)}
            {l.isPackaging ? t("cb.packagingParen") : ""} {Math.round(l.share * 100)}%
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}
