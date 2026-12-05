"use client";

import { useEffect, useRef } from "react";
import {
  costProduct,
  effectiveIngredient,
  effectiveIngredients,
  indexIngredients,
  isFranchise,
  marginTarget,
  pricePerBaseUnit,
} from "@/lib/costing/calc";
import type { CostingState, Ingredient } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { packLabel, pct, rm } from "./format";

const MAX_ROWS = 5;

export type PriceChange = {
  ingredient: string;
  /** Pack price and size before and after, for the first line. */
  from: string;
  to: string;
  /** Cost per g/ml/piece went up or down (unchanged: no alert at all). */
  direction: "up" | "down";
  target: number;
  rows: {
    productId: string;
    name: string;
    before: number | null;
    after: number | null;
    crossedBelow: boolean;
    crossedAbove: boolean;
  }[];
};

/**
 * What saving `next` would do to every product that uses it. Null when it is
 * a new ingredient or its cost per g/ml/piece does not change (e.g. only the
 * name was edited), so no message is shown.
 */
export function priceChangeFor(state: CostingState, next: Omit<Ingredient, "id"> & { id?: string }): PriceChange | null {
  const raw = next.id ? state.ingredients.find((i) => i.id === next.id) : undefined;
  if (!raw) return null;
  // Compare the prices used for costing (HQ's, if HQ supplies it in franchise mode).
  const franchise = isFranchise(state);
  const updated: Ingredient = { ...raw, ...next, id: raw.id };
  const old = effectiveIngredient(raw, franchise);
  const nextEff = effectiveIngredient(updated, franchise);
  const a = pricePerBaseUnit(old);
  const b = pricePerBaseUnit(nextEff);
  if (a === null || b === null || Math.abs(a - b) < 1e-12) return null;

  const target = marginTarget(state);
  const current = effectiveIngredients(state);
  const before = indexIngredients(current);
  const after = indexIngredients(current.map((i) => (i.id === raw.id ? nextEff : i)));
  const rows = state.products
    .filter((p) => p.recipe.some((l) => l.ingredientId === old.id))
    .map((p) => {
      const mb = costProduct(p, before, target).marginPct;
      const ma = costProduct(p, after, target).marginPct;
      return {
        productId: p.id,
        name: p.name,
        before: mb,
        after: ma,
        crossedBelow: mb !== null && ma !== null && mb >= target && ma < target,
        crossedAbove: mb !== null && ma !== null && mb < target && ma >= target,
      };
    });
  return {
    ingredient: next.name,
    from: `${rm(old.purchasePrice)} / ${packLabel(old.packSize, old.packUnit)}`,
    to: `${rm(nextEff.purchasePrice)} / ${packLabel(nextEff.packSize, nextEff.packUnit)}`,
    direction: b > a ? "up" : "down",
    target,
    rows,
  };
}

/** Message after an ingredient's price is saved: every product that uses it,
 *  margin before → after. Products that fell below the target are red (with a
 *  link to the advice), ones that rose above it green. Stays until dismissed. */
export default function PriceChangeAlert({
  change,
  onDismiss,
  onAdvice,
}: {
  change: PriceChange;
  onDismiss: () => void;
  onAdvice: () => void;
}) {
  const { t } = useI18n();
  const { ingredient, from, to, direction, target, rows } = change;
  const fell = rows.filter((r) => r.crossedBelow);
  const rose = rows.filter((r) => r.crossedAbove);
  // Dishes that crossed the target first, so they are never hidden by the cap.
  const shown = [...rows]
    .sort((a, b) => Number(b.crossedBelow || b.crossedAbove) - Number(a.crossedBelow || a.crossedAbove))
    .slice(0, MAX_ROWS);
  const ref = useRef<HTMLElement>(null);
  // On a phone, "Use market price" is tapped far down the list: bring the
  // message into view whenever a new change arrives.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [change]);
  return (
    <section
      ref={ref}
      role="status"
      aria-labelledby="price-change-title"
      className={`mb-6 rounded-lg border border-l-4 px-4 py-3 text-sm ${
        fell.length > 0 ? "border-loss/25 border-l-loss bg-loss-soft" : "border-line border-l-gain bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="price-change-title" className="font-semibold">
            {t("alert.updated", { name: ingredient })}
          </h2>
          <p className={`mt-0.5 ${direction === "down" ? "text-gain-strong" : "text-muted"}`}>
            {from} → {to}
            {direction === "down" ? t("alert.cheaper") : t("alert.dearer")}
          </p>
        </div>
        <button type="button" onClick={onDismiss} className="btn btn-sm" aria-label={t("alert.dismissAria")}>
          {t("common.dismiss")}
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="mt-2 text-muted">{t("alert.unused")}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1">
          {shown.map((r) => (
            <li
              key={r.productId}
              className={r.crossedBelow ? "font-semibold text-loss" : r.crossedAbove ? "font-semibold text-gain-strong" : ""}
            >
              {r.name} {pct(r.before)} → {pct(r.after)}
              {r.crossedBelow && <> {t("alert.nowBelow", { target })}</>}
              {r.crossedAbove && <> {t("alert.nowAbove", { target })}</>}
            </li>
          ))}
          {rows.length > MAX_ROWS && <li className="text-muted">{t("alert.more", { n: rows.length - MAX_ROWS })}</li>}
        </ul>
      )}

      {fell.length > 0 && (
        <p className="mt-2">
          <button type="button" onClick={onAdvice} className="text-action text-sm">
            {t("alert.getAdvice")}
          </button>
        </p>
      )}
      {fell.length === 0 && rose.length > 0 && (
        <p className="mt-2 text-gain-strong">
          {t("alert.roseNow", { names: rose.map((r) => r.name).join(", "), target })}
        </p>
      )}
    </section>
  );
}
