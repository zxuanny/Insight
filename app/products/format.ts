import { convert, pricePerBaseUnit } from "@/lib/costing/calc";
import type { Ingredient, Unit } from "@/lib/costing/types";

export const rm = (n: number) => `RM ${n.toFixed(2)}`;

export const pct = (n: number | null, digits = 1) =>
  n === null ? "—" : `${n.toFixed(digits)}%`;

export const signedPct = (n: number, digits = 1) =>
  `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;

export const packLabel = (size: number, unit: Unit) => `${size} ${unit}`;

/** Readable unit price: per kg, per litre or per piece. */
export function unitPriceLabel(ing: Ingredient): string {
  const perBase = pricePerBaseUnit(ing);
  if (perBase === null) return "—";
  if (convert(1, "kg", ing.packUnit) !== null) return `${rm(perBase * 1000)} / kg`;
  if (convert(1, "l", ing.packUnit) !== null) return `${rm(perBase * 1000)} / l`;
  return `${rm(perBase)} / ${ing.packUnit === "biji" ? "biji" : "pc"}`;
}

export function shortDate(isoDay: string | null): string {
  if (!isoDay) return "";
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Parse a user-typed number; null if empty or invalid. */
export function parseNum(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
