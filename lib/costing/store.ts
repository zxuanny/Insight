"use client";

import { useCallback, useSyncExternalStore } from "react";
import { isUnit } from "./calc";
import { demoState, firstRestaurantSample, franchiseDemoState } from "./demo";
import { isRoundingStep, isValidWarn, settingsOf } from "./settings";
import { CATEGORIES, LEGACY_CATEGORIES, type CostingState } from "./types";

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
        (p.category === undefined || ([...CATEGORIES, ...LEGACY_CATEGORIES] as readonly string[]).includes(p.category)) &&
        Array.isArray(p.recipe) &&
        p.recipe.every((l) => typeof l.ingredientId === "string" && num(l.quantity) && isUnit(l.unit)),
    )
  );
}

/** Product ids of the earlier coffee-shop / bakery sample menus (SME bakery
 *  and the sandwich-and-coffee franchise kiosk). */
const OLD_DEMO_PRODUCT_IDS = new Set([
  "prd-croissant", "prd-eggtart", "prd-muffin", "prd-kayatoast", "prd-chickenpuff", "prd-cheesebun",
  "fr-p-chicken", "fr-p-eggmayo", "fr-p-cheesetoast", "fr-p-kayatoast", "fr-p-latte", "fr-p-icedwhite",
]);

/** JSON with object keys in a fixed order, for comparing saved rows. */
const canonical = (x: unknown): string =>
  JSON.stringify(x, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  );

/** True only if every ingredient and product is exactly as in `sample`: any
 *  edit, addition or deletion makes it the owner's data. */
function sameRows(s: CostingState, sample: CostingState): boolean {
  return canonical([s.ingredients, s.products]) === canonical([sample.ingredients, sample.products]);
}

/** Brings data saved by earlier versions up to date, and saves it once:
 *  - the old coffee/bakery sample, still untouched (every row demo), becomes
 *    the Malaysian restaurant sample of the same kind; settings are kept and
 *    nothing the owner added is ever replaced;
 *  - the first restaurant sample, still exactly as released, gets the current
 *    sample's ingredients and products; settings are kept;
 *  - products in the retired "bakery" category move to "other". */
function migrate(s: CostingState): CostingState {
  let next = s;
  const untouchedOldDemo =
    s.products.length > 0 &&
    s.products.every((p) => p.demo) &&
    s.ingredients.every((i) => i.demo) &&
    s.products.some((p) => OLD_DEMO_PRODUCT_IDS.has(p.id));
  if (untouchedOldDemo) {
    const franchise = s.products.some((p) => p.id.startsWith("fr-"));
    next = franchise
      ? { ...franchiseDemoState(), ...settingsOf(s), businessType: "franchise" }
      : { ...demoState(), ...settingsOf(s) };
  } else if (sameRows(s, firstRestaurantSample())) {
    const { ingredients, products } = demoState();
    next = { ...s, ingredients, products };
  }
  if (next.products.some((p) => (p.category as string) === "bakery")) {
    next = {
      ...next,
      products: next.products.map((p) => ((p.category as string) === "bakery" ? { ...p, category: "other" } : p)),
    };
  }
  if (next !== s) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Can't persist: use the migrated data for this session only.
    }
  }
  return next;
}

function load(): CostingState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidState(parsed)) return migrate(parsed);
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

/** Set while signed in with a real account: every saved change is also sent here. */
let remoteSaver: ((s: CostingState) => void) | null = null;
export function setRemoteSaver(fn: ((s: CostingState) => void) | null) {
  remoteSaver = fn;
}

function save(next: CostingState, remote = true) {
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
  if (remote) remoteSaver?.(next);
}

/** Data loaded from the account: shown and cached locally, not sent back. */
export function replaceState(next: unknown): boolean {
  if (!isValidState(next)) return false;
  save(migrate(next), false);
  return true;
}

/** Sign-out of a real account: forget the local copy (the next visitor
 *  starts from the sample again). */
export function clearLocalState() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
  current = null;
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
