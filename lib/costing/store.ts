"use client";

import { useCallback, useSyncExternalStore } from "react";
import { isUnit } from "./calc";
import { demoState } from "./demo";
import type { CostingState } from "./types";

const STORAGE_KEY = "insight.costing.v1";

let current: CostingState | null = null;
const listeners = new Set<() => void>();

function isValidState(x: unknown): x is CostingState {
  if (!x || typeof x !== "object") return false;
  const s = x as CostingState;
  return (
    s.version === 1 &&
    Array.isArray(s.ingredients) &&
    Array.isArray(s.products) &&
    s.ingredients.every(
      (i) => typeof i.id === "string" && typeof i.name === "string" &&
        typeof i.purchasePrice === "number" && typeof i.packSize === "number" && isUnit(i.packUnit),
    ) &&
    s.products.every(
      (p) => typeof p.id === "string" && typeof p.name === "string" &&
        typeof p.sellingPrice === "number" && typeof p.batchYield === "number" &&
        Array.isArray(p.recipe) &&
        p.recipe.every((l) => typeof l.ingredientId === "string" && typeof l.quantity === "number" && isUnit(l.unit)),
    )
  );
}

function load(): CostingState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidState(parsed)) return parsed;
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
