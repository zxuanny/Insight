"use client";

import { useCallback, useSyncExternalStore } from "react";
import { isUnit } from "./calc";
import { demoState } from "./demo";
import { isRoundingStep, isValidWarn } from "./settings";
import { CATEGORIES, type CostingState } from "./types";

const STORAGE_KEY = "lakulaba.costing.v1";
/** Key used before the rename to LakuLaba; read once so saved data survives. */
const LEGACY_STORAGE_KEY = "insight.costing.v1";

let current: CostingState | null = null;
const listeners = new Set<() => void>();

const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

function isValidState(x: unknown): x is CostingState {
  if (!x || typeof x !== "object") return false;
  const s = x as CostingState;
  return (
    s.version === 1 &&
    Array.isArray(s.ingredients) &&
    Array.isArray(s.products) &&
    (s.targetMarginPct === undefined || num(s.targetMarginPct)) &&
    (s.businessType === undefined || s.businessType === "sme" || s.businessType === "franchise") &&
    (s.shopName === undefined || typeof s.shopName === "string") &&
    (s.address === undefined || typeof s.address === "string") &&
    (s.openingHours === undefined || typeof s.openingHours === "string") &&
    (s.warnPoints === undefined || isValidWarn(s.warnPoints)) &&
    (s.roundingStep === undefined || isRoundingStep(s.roundingStep)) &&
    (s.pricingStrategy === undefined || s.pricingStrategy === "target" || s.pricingStrategy === "round" || s.pricingStrategy === "cushion") &&
    (s.phone === undefined || typeof s.phone === "string") &&
    (s.bizHours === undefined || (typeof s.bizHours === "object" && s.bizHours !== null && Array.isArray(s.bizHours.days))) &&
    (s.profile === undefined || (typeof s.profile === "object" && s.profile !== null)) &&
    (s.notify === undefined || (typeof s.notify === "object" && s.notify !== null)) &&
    s.ingredients.every(
      (i) => typeof i.id === "string" && typeof i.name === "string" &&
        num(i.purchasePrice) && num(i.packSize) && isUnit(i.packUnit) &&
        (i.hqSupplyPrice === undefined || num(i.hqSupplyPrice)),
    ) &&
    s.products.every(
      (p) => typeof p.id === "string" && typeof p.name === "string" &&
        num(p.sellingPrice) && num(p.batchYield) &&
        (p.hqRecommendedPrice === undefined || num(p.hqRecommendedPrice)) &&
        (p.weeklySales === undefined || (num(p.weeklySales) && p.weeklySales > 0)) &&
        (p.category === undefined || (CATEGORIES as readonly string[]).includes(p.category)) &&
        Array.isArray(p.recipe) &&
        p.recipe.every((l) => typeof l.ingredientId === "string" && num(l.quantity) && isUnit(l.unit)),
    )
  );
}

/** Market links added to demo ingredients after people had already saved
 *  data. Applied once per browser (marker key), only where the ingredient has
 *  no link; prices are never touched, and a link the user clears later stays
 *  cleared. */
const LATE_DEMO_LINKS: Record<string, string> = { "ing-milk": "fresh_milk" };
const LATE_DEMO_LINKS_KEY = "lakulaba.lateDemoLinks.v1";

function withLateDemoLinks(s: CostingState): CostingState {
  if (window.localStorage.getItem(LATE_DEMO_LINKS_KEY)) return s;
  const next = {
    ...s,
    ingredients: s.ingredients.map((i) =>
      i.marketGroup === undefined && LATE_DEMO_LINKS[i.id] ? { ...i, marketGroup: LATE_DEMO_LINKS[i.id] } : i,
    ),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.localStorage.setItem(LATE_DEMO_LINKS_KEY, "1");
  } catch {
    // Can't persist: use the link for this session only.
  }
  return next;
}

function load(): CostingState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidState(parsed)) return withLateDemoLinks(parsed);
    }
  } catch {
    // Storage blocked or corrupt: fall back to demo data (kept in memory).
  }
  return demoState();
}

function getSnapshot(): CostingState {
  if (current === null) current = load();
  return current;
}

function getServerSnapshot(): CostingState | null {
  return null; // localStorage only exists in the browser
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      current = load();
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function save(next: CostingState) {
  // Last line of defence: never store NaN, Infinity or a malformed state.
  if (!isValidState(next)) {
    console.error("Refused to save invalid costing data.");
    return;
  }
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Quota or privacy mode: keep working in memory for this session.
  }
  listeners.forEach((l) => l());
}

/** Costing state from localStorage (demo data on first visit). `state` is
 *  null during server rendering and the first client render. */
export function useCostingState() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const update = useCallback((fn: (s: CostingState) => CostingState) => {
    save(fn(getSnapshot()));
  }, []);
  return { state, update };
}

export function newId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}
