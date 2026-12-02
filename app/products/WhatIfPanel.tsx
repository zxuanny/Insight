"use client";

import { useState } from "react";
import { changedPrice, effectiveIngredients, marginTarget, monthlyGross, whatIf } from "@/lib/costing/calc";
import type { CostingState } from "@/lib/costing/types";
import { parseNum, pct, rm, rm0, rmOrLoss, round2, signedRm0 } from "./format";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ApplyStatus, useConfirmApply } from "./useConfirmApply";

const PRESETS = [10, 20, -10];
const SLIDER_MIN = -30;
const SLIDER_MAX = 30;

/** Change between two money amounts as shown on screen: worked out from the
 *  rounded (2-decimal) figures, so "RM 2.14 → RM 2.14" can never come with
 *  "+RM 0.01". */
const shownDelta = (before: number, after: number) => round2(round2(after) - round2(before));

/** "+RM 0.12 per item" / "−RM 0.12 per item". `delta` is already rounded. */
function ProfitDelta({ delta }: { delta: number }) {
  const { t } = useI18n();
  const r = delta;
  if (r === 0) return <span className="text-xs text-muted">{t("whatif.noChangePerItem")}</span>;
  return (
    <span className={`text-xs font-semibold ${r < 0 ? "text-loss" : "text-gain"}`}>
      {t("whatif.deltaPerItem", { sign: r < 0 ? "−" : "+", amount: Math.abs(r).toFixed(2) })}
    </span>
  );
}

const clamp = (m: number | null) => (m === null ? 0 : Math.min(Math.max(m, 0), 100));

/** "Now" and "After" margins as two bars on the same 0–100% scale, with the
 *  target margin marked. */
function MarginPair({ before, after, target }: { before: number | null; after: number | null; target: number }) {
  const { t } = useI18n();
  const rows = [
    { key: t("whatif.now"), value: before, bar: "bg-line-strong", text: "text-muted" },
    {
      key: t("whatif.after"),
      value: after,
      bar: after !== null && after < target ? "bg-rise" : "bg-gain",
      text: after !== null && after < target ? "font-semibold text-loss" : "font-semibold text-gain",
    },
  ];
  return (
    <div
      className="relative flex flex-col gap-1.5"
      role="img"
      aria-label={t("whatif.marginAria", { before: pct(before), after: pct(after), target })}
    >
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-xs" aria-hidden="true">
          <span className="w-12 shrink-0 text-muted">{r.key}</span>
          <div className="relative h-2.5 flex-1 rounded-full bg-cream">
            <div className={`smooth-width h-full rounded-full ${r.bar}`} style={{ width: `${clamp(r.value)}%` }} />
            <div className="absolute -top-1 -bottom-1 w-px bg-ink/60" style={{ left: `${target}%` }} />
          </div>
          <span className={`w-12 shrink-0 text-right ${r.text}`}>{pct(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

function PtsChip({ pts }: { pts: number | null }) {
  const { t } = useI18n();
  if (pts === null) return <span className="text-muted">—</span>;
  const r = Math.round(pts * 10) / 10;
  if (r === 0) return <span className="chip bg-cream text-muted">{t("common.noChange")}</span>;
  const down = r < 0;
  return (
    <span className={`chip text-xs ${down ? "bg-loss-soft text-loss" : "bg-gain-soft text-gain"}`}>
      <span aria-hidden="true">{down ? "▼ " : "▲ "}</span>
      <span className="sr-only">{down ? t("common.down") : t("common.up")} </span>
      {t("whatif.pts", { n: Math.abs(r).toFixed(1) })}
    </span>
  );
}

export default function WhatIfPanel({
  state,
  onApply,
}: {
  state: CostingState;
  /** Save the changed price as the ingredient's new purchase price. */
  onApply?: (ingredientId: string, pct: number) => void;
}) {
  const { t } = useI18n();
  // Confirm, save, then a success message (same flow as Pricing advice "Apply").
  const { message: applied, run: confirmApply, dialog } = useConfirmApply();
  // At the price used for costing: HQ's supply price where it applies (franchise).
  const used = effectiveIngredients(state).filter((i) =>
    state.products.some((p) => p.recipe.some((l) => l.ingredientId === i.id)),
  );
  const [ingredientId, setIngredientId] = useState(
    () => used.find((i) => i.id === "ing-butter")?.id ?? used[0]?.id ?? "",
  );
  const [pctStr, setPctStr] = useState("10");
  const target = marginTarget(state);

  const selected = used.find((i) => i.id === ingredientId) ?? used[0];
  const change = parseNum(pctStr);
  const validChange = change !== null && change > -100 && change <= 1000;
  const rows = selected && validChange ? whatIf(state, selected.id, change) : [];
  // The slider covers the common range; typed values outside it pin it to the end.
  const sliderValue = Math.min(Math.max(Math.round(change ?? 0), SLIDER_MIN), SLIDER_MAX);

  if (used.length === 0) {
    return <p className="text-sm text-muted">{t("whatif.empty")}</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-wrap items-end gap-4 p-5">
        <label className="field-label">
          {t("whatif.ifPrice")}
          <select className="field" value={selected?.id} onChange={(e) => setIngredientId(e.target.value)}>
            {used.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </label>
        <label className="field-label">
          {t("whatif.changesBy")}
          <input
            className="field w-24 text-right"
            inputMode="decimal"
            value={pctStr}
            aria-invalid={!validChange}
            aria-describedby={validChange ? undefined : "whatif-pct-error"}
            onChange={(e) => setPctStr(e.target.value)}
          />
        </label>
        <div className="field-label min-w-[12rem] flex-1 sm:max-w-xs">
          <span id="whatif-slider-label">{t("whatif.drag")}</span>
          <input
            type="range"
            min={SLIDER_MIN}
            max={SLIDER_MAX}
            step={1}
            value={sliderValue}
            onChange={(e) => setPctStr(e.target.value)}
            aria-labelledby="whatif-slider-label"
            aria-valuetext={`${sliderValue > 0 ? "+" : ""}${sliderValue}%`}
            className="h-10 w-full cursor-pointer accent-crust sm:h-9"
          />
          <span className="flex justify-between text-[0.6875rem]" aria-hidden="true">
            <span>{SLIDER_MIN}%</span>
            <span>0</span>
            <span>+{SLIDER_MAX}%</span>
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 pb-1" role="group" aria-label={t("whatif.quick")}>
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={change === p}
              onClick={() => setPctStr(String(p))}
              className={`btn btn-sm rounded-full ${change === p ? "btn-pressed" : ""}`}
            >
              {p > 0 ? `+${p}` : p}%
            </button>
          ))}
        </div>
      </div>

      {!validChange ? (
        <p id="whatif-pct-error" className="text-sm text-loss" role="alert">
          {pctStr.trim() === "" ? `${t("whatif.errEmpty")} ` : change === null ? `${t("whatif.errNan")} ` : ""}
          {t("whatif.errRange")}
        </p>
      ) : (
        <>
          {selected && (
            <p>
              {selected.name}: {rm(selected.purchasePrice)} →{" "}
              <strong className="font-semibold">{rm(changedPrice(selected.purchasePrice, change as number))}</strong>{" "}
              {t("whatif.per", { size: selected.packSize, unit: selected.packUnit })}.{" "}
              {t(state.products.length === 1 ? "whatif.affects.one" : "whatif.affects.other", {
                n: rows.length,
                total: state.products.length,
              })}{" "}
              <span className="text-sm text-muted">{t("whatif.notChanged")}</span>
              {onApply && change !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const newPrice = rm(Math.round(changedPrice(selected.purchasePrice, change as number) * 100) / 100);
                    void confirmApply(
                      {
                        title: t("whatif.confirmTitle", { price: newPrice, name: selected.name }),
                        body: t("whatif.confirmBody"),
                        confirmLabel: t("whatif.confirmYes"),
                        cancelLabel: t("common.cancel"),
                      },
                      () => {
                        onApply(selected.id, change as number);
                        setPctStr("0");
                      },
                      t("whatif.success", { name: selected.name, price: newPrice, size: selected.packSize, unit: selected.packUnit }),
                    );
                  }}
                  className="btn btn-sm ml-2 align-baseline"
                >
                  {t("whatif.use")}
                </button>
              )}
            </p>
          )}
          <ApplyStatus message={applied} />
          <ul className="card divide-y divide-line">
            {rows.map((r) => (
              <li key={r.productId} className="grid grid-cols-1 gap-4 px-5 py-4 md:grid-cols-[1.1fr_1fr_1.6fr] md:items-center">
                <div>
                  <p className="font-semibold">{r.name}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {t("whatif.costPerItem")} {rm(r.before.costPerItem)} → <span className="text-ink">{rm(r.after.costPerItem)}</span>{" "}
                    <span className="text-xs">
                      {(() => {
                        const d = shownDelta(r.before.costPerItem, r.after.costPerItem);
                        return d === 0 ? `(${t("common.noChange")})` : `(${d > 0 ? "+" : "−"}${rm(Math.abs(d))})`;
                      })()}
                    </span>
                  </p>
                </div>
                <div className="text-sm">
                  <p className="text-xs text-muted">{t("whatif.profitPerItem")}</p>
                  <p>
                    {rmOrLoss(r.before.grossProfit, t)} →{" "}
                    <span className={`font-semibold ${r.after.grossProfit < 0 ? "text-loss" : ""}`}>{rmOrLoss(r.after.grossProfit, t)}</span>
                  </p>
                  <ProfitDelta delta={shownDelta(r.before.grossProfit, r.after.grossProfit)} />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <MarginPair before={r.before.marginPct} after={r.after.marginPct} target={target} />
                  </div>
                  <PtsChip pts={r.marginChangePts} />
                </div>
                {(() => {
                  const weekly = state.products.find((p) => p.id === r.productId)?.weeklySales;
                  if (weekly === undefined || !r.before.hasRecipe || !r.after.complete) return null;
                  const from = monthlyGross(r.before.grossProfit, weekly);
                  const to = monthlyGross(r.after.grossProfit, weekly);
                  return (
                    <p className="text-xs text-muted md:col-span-3">
                      {t("wk.whatif", { from: rm0(from), to: rm0(to), delta: signedRm0(to - from), n: weekly })}
                    </p>
                  );
                })()}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{t("whatif.legend", { target })}</p>
        </>
      )}
      {dialog}
    </div>
  );
}
