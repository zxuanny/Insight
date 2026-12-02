"use client";

import { useState } from "react";
import {
  changedPrice,
  effectiveIngredients,
  marginTarget,
  monthlyGross,
  whatIf,
} from "@/lib/costing/calc";
import type { CostingState } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import Kpi from "../ui/Kpi";
import MarginPill from "../ui/MarginPill";
import ProductIcon from "../ui/ProductIcon";
import { parseNum, pct, rm, rm0, round2, signedRm0, unitPriceLabel } from "./format";
import { ApplyStatus, useConfirmApply } from "./useConfirmApply";

/** The three quick scenarios, like the prototype. */
const PRESETS = [10, 20, -10];

/** Change between two money amounts as shown on screen: worked out from the
 *  rounded (2-decimal) figures, so "RM 2.14 → RM 2.14" can never come with
 *  "+RM 0.01". */
const shownDelta = (before: number, after: number) => round2(round2(after) - round2(before));

const clamp = (m: number | null) => (m === null ? 0 : Math.min(Math.max(m, 0), 100));

/** "Before" and "After" margins as two bars on the same 0–100% scale, with the
 *  target margin marked (prototype before/after bars). */
function MarginPair({ before, after, target }: { before: number | null; after: number | null; target: number }) {
  const { t } = useI18n();
  const rows = [
    { key: t("whatif.now"), value: before, bar: "bg-tan", text: "text-muted" },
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
        <div key={r.key} className="grid grid-cols-[64px_minmax(0,1fr)_58px] items-center gap-2 text-[13.5px]" aria-hidden="true">
          <span className="text-[13px] text-muted">{r.key}</span>
          <div className="relative h-2.5 rounded-full bg-cream">
            <div className={`smooth-width h-full rounded-full ${r.bar}`} style={{ width: `${clamp(r.value)}%` }} />
            <div className="absolute -bottom-1 -top-1 w-0.5 rounded bg-ink" style={{ left: `${target}%` }} />
          </div>
          <span className={`text-right ${r.text}`}>{pct(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** "▲ 0.40 points" in red when it hurts, "▼ 0.40 points" in green. */
function Delta({ value, unit = "" }: { value: number; unit?: string }) {
  const { t } = useI18n();
  const r = Math.round(value * 100) / 100;
  if (r === 0) return <span className="text-muted">0.00</span>;
  const worse = unit ? r < 0 : r > 0; // margin down is bad; cost up is bad
  return (
    <span className={`whitespace-nowrap font-semibold ${worse ? "text-loss" : "text-gain"}`}>
      <span aria-hidden="true" className="mr-1 text-[0.7em]">
        {r > 0 ? "▲" : "▼"}
      </span>
      <span className="sr-only">{r > 0 ? t("common.up") : t("common.down")} </span>
      {Math.abs(r).toFixed(2)}
      {unit && ` ${unit}`}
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

  if (used.length === 0) {
    return <p className="card p-7 text-center text-muted">{t("whatif.empty")}</p>;
  }

  const newPrice = selected && validChange ? changedPrice(selected.purchasePrice, change as number) : null;
  const newlyBelow = rows.filter(
    (r) => r.after.marginPct !== null && r.before.marginPct !== null && r.after.marginPct < target && r.before.marginPct >= target,
  ).length;
  const newlyAbove = rows.filter(
    (r) => r.after.marginPct !== null && r.before.marginPct !== null && r.after.marginPct >= target && r.before.marginPct < target,
  ).length;
  const comparable = rows.filter((r) => r.before.marginPct !== null && r.after.marginPct !== null);
  const avgA = comparable.length ? comparable.reduce((s, r) => s + (r.before.marginPct as number), 0) / comparable.length : null;
  const avgB = comparable.length ? comparable.reduce((s, r) => s + (r.after.marginPct as number), 0) / comparable.length : null;

  // Monthly effect: only products with the owner's own sold-per-week number.
  const weeklyOf = (id: string) => state.products.find((p) => p.id === id)?.weeklySales;
  const withEstimate = rows.filter((r) => weeklyOf(r.productId) !== undefined && r.before.hasRecipe && r.after.complete);
  const monthly = withEstimate.reduce(
    (s, r) => s + monthlyGross(r.after.grossProfit - r.before.grossProfit, weeklyOf(r.productId) as number),
    0,
  );
  const anyEstimate = state.products.some((p) => p.weeklySales !== undefined);

  const pctTxt = change === null ? "" : `${change > 0 ? "+" : ""}${change}`;
  const summary =
    change === 0
      ? t("sim.sumZero")
      : t(change !== null && change > 0 ? "sim.sumUp" : "sim.sumDown", {
          name: selected.name,
          pct: Math.abs(change ?? 0),
          n: rows.length,
          a: avgA === null ? "—" : avgA.toFixed(1),
          b: avgB === null ? "—" : avgB.toFixed(1),
        }) +
        (newlyBelow > 0 ? ` ${t("sim.sumNewly", { k: newlyBelow, target })}` : "") +
        (newlyAbove > 0 ? ` ${t("sim.sumNewlyAbove", { k: newlyAbove, target })}` : "") +
        (withEstimate.length > 0 ? ` ${t("sim.sumMonthly", { amount: signedRm0(monthly) })}` : "");

  async function applyNewPrice() {
    if (!selected || !onApply || !validChange || change === 0) return;
    const price = rm(Math.round(changedPrice(selected.purchasePrice, change as number) * 100) / 100);
    await confirmApply(
      {
        title: t("whatif.confirmTitle", { price, name: selected.name }),
        body: t("whatif.confirmBody"),
        confirmLabel: t("whatif.confirmYes"),
        cancelLabel: t("common.cancel"),
      },
      () => {
        onApply(selected.id, change as number);
        setPctStr("0");
      },
      t("whatif.success", { name: selected.name, price, size: selected.packSize, unit: selected.packUnit }),
    );
  }

  return (
    <div className="flex flex-col gap-[14px]">
      {/* Controls */}
      <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("nav.whatif")}>
        <div className="flex flex-wrap items-end gap-3.5">
          <label className="field-label min-w-[180px] flex-[2] text-[13.5px]">
            {t("sim.ingredient")}
            <select className="field" value={selected?.id} onChange={(e) => setIngredientId(e.target.value)}>
              {used.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label w-40 text-[13.5px] max-[760px]:w-full">
            {t("sim.priceChange")}
            <input
              className="field"
              inputMode="decimal"
              value={pctStr}
              aria-invalid={!validChange}
              aria-describedby={validChange ? undefined : "whatif-pct-error"}
              onChange={(e) => setPctStr(e.target.value)}
            />
          </label>
          <div role="group" aria-label={t("sim.scenarios")}>
            <p className="mb-1.5 text-[13px] text-muted">{t("sim.scenarios")}</p>
            <div className="flex gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={change === p}
                  onClick={() => setPctStr(String(p))}
                  className={`btn btn-sm ${change === p ? "btn-pressed" : ""}`}
                >
                  {p > 0 ? `+${p}` : p}%
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-[13.5px] text-muted">{t("sim.hint")}</p>
      </section>

      {!validChange ? (
        <p id="whatif-pct-error" className="notice notice-err" role="alert">
          {pctStr.trim() === "" ? `${t("whatif.errEmpty")} ` : change === null ? `${t("whatif.errNan")} ` : ""}
          {t("whatif.errRange")}
        </p>
      ) : (
        selected &&
        newPrice !== null && (
          <>
            {/* Four numbers */}
            <dl className="grid grid-cols-4 gap-[14px] max-[900px]:grid-cols-2 max-[420px]:grid-cols-1">
              <Kpi
                accent="brown"
                label={t("sim.orig")}
                value={rm(selected.purchasePrice)}
                note={t("whatif.per", { size: selected.packSize, unit: selected.packUnit })}
              />
              <Kpi
                accent={(change as number) > 0 ? "red" : (change as number) < 0 ? "green" : "brown"}
                label={t("sim.new")}
                value={rm(newPrice)}
                note={t("sim.changePct", { pct: pctTxt })}
              />
              <Kpi
                accent="brown"
                label={t("sim.affected")}
                value={
                  <>
                    {rows.length}
                    <small className="ml-1.5 text-sm font-normal text-muted">{t("hd.ofN", { n: state.products.length })}</small>
                  </>
                }
                note={t(newlyBelow === 1 ? "sim.newly.one" : "sim.newly.other", { n: newlyBelow, target })}
              />
              {anyEstimate && withEstimate.length > 0 ? (
                <Kpi
                  accent={monthly < 0 ? "red" : "green"}
                  label={t("sim.monthChange")}
                  value={<span className={monthly < 0 ? "text-loss" : "text-gain"}>{signedRm0(monthly)}</span>}
                  note={t("sim.monthSub")}
                />
              ) : (
                <Kpi accent="amber" label={t("sim.monthPromptTitle")} value="—" note={t("sim.monthPrompt")} />
              )}
            </dl>
            <p className="text-[13.5px] text-muted">
              {t("sim.unitLine", {
                a: unitPriceLabel(selected),
                b: unitPriceLabel({ ...selected, purchasePrice: newPrice }),
              })}
            </p>

            {rows.length === 0 ? (
              <p className="card p-7 text-center text-muted">{t("sim.none", { name: selected.name })}</p>
            ) : (
              <>
                <p className="notice notice-info !mb-0">{summary}</p>

                {/* Before and after bars */}
                <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="ba-heading">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 id="ba-heading" className="text-[17px] font-semibold">{t("sim.beforeAfter")}</h2>
                    <span className="text-[13px] text-muted">{t("sim.tick", { target })}</span>
                  </div>
                  <ul>
                    {rows.map((r) => (
                      <li key={r.productId} className="border-b border-line py-3 last:border-0">
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2 font-semibold">
                            <ProductIcon productId={r.productId} size={26} />
                            {r.name}
                          </span>
                          {r.marginChangePts !== null && <Delta value={r.marginChangePts} unit={t("sim.pts")} />}
                        </div>
                        <MarginPair before={r.before.marginPct} after={r.after.marginPct} target={target} />
                        {weeklyOf(r.productId) !== undefined && r.before.hasRecipe && r.after.complete && (
                          <p className="mt-1.5 text-xs text-muted">
                            {t("wk.whatif", {
                              from: rm0(monthlyGross(r.before.grossProfit, weeklyOf(r.productId) as number)),
                              to: rm0(monthlyGross(r.after.grossProfit, weeklyOf(r.productId) as number)),
                              delta: signedRm0(
                                monthlyGross(r.after.grossProfit - r.before.grossProfit, weeklyOf(r.productId) as number),
                              ),
                              n: weeklyOf(r.productId) as number,
                            })}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Affected products */}
                <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="aff-heading">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="aff-heading" className="text-[17px] font-semibold">{t("sim.affectedTitle")}</h2>
                    {onApply && (
                      <button type="button" className="btn btn-primary btn-sm" disabled={change === 0} onClick={applyNewPrice}>
                        {t("sim.apply")}
                      </button>
                    )}
                  </div>
                  <ApplyStatus message={applied} />
                  <div className="mt-1.5 overflow-x-auto max-[760px]:overflow-visible">
                    <table className="ledger rt">
                      <thead>
                        <tr>
                          <th scope="col">{t("pc.colProduct")}</th>
                          <th scope="col" className="num">{t("sim.origCost")}</th>
                          <th scope="col" className="num">{t("sim.newCost")}</th>
                          <th scope="col" className="num">{t("sim.costChange")}</th>
                          <th scope="col" className="num">{t("sim.origMargin")}</th>
                          <th scope="col" className="num">{t("sim.newMargin")}</th>
                          <th scope="col" className="num">{t("sim.marginChange")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.productId}>
                            <td data-label="" className="first">
                              <span className="flex items-center gap-2.5 font-semibold">
                                <ProductIcon productId={r.productId} size={30} />
                                {r.name}
                              </span>
                            </td>
                            <td data-label={t("sim.origCost")} className="num">{rm(r.before.costPerItem)}</td>
                            <td data-label={t("sim.newCost")} className="num">{rm(r.after.costPerItem)}</td>
                            <td data-label={t("sim.costChange")} className="num">
                              <Delta value={shownDelta(r.before.costPerItem, r.after.costPerItem)} />
                            </td>
                            <td data-label={t("sim.origMargin")} className="num">{pct(r.before.marginPct)}</td>
                            <td data-label={t("sim.newMargin")} className="num">
                              <MarginPill value={r.after.marginPct} target={target} />
                            </td>
                            <td data-label={t("sim.marginChange")} className="num">
                              {r.marginChangePts === null ? "—" : <Delta value={r.marginChangePts} unit={t("sim.pts")} />}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </>
        )
      )}
      {dialog}
    </div>
  );
}
