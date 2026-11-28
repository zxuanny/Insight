import { convert, pricePerBaseUnit } from "@/lib/costing/calc";
import type { Ingredient, Unit } from "@/lib/costing/types";

/** Round to the sen, half up (2.145 -> 2.15; plain toFixed gives 2.14
 *  because 2.145 is stored as 2.14499...). */
export const round2 = (n: number) => Math.sign(n) * (Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100);

export const rm = (n: number) => `RM ${round2(n).toFixed(2)}`;

/** "profit RM 1.88" or "loss RM 0.40" — never "profit RM -0.40". */
export function profitText(n: number, capital = false): string {
  const loss = Math.round(n * 100) < 0;
  const word = loss ? "loss" : "profit";
  return `${capital ? word[0].toUpperCase() + word.slice(1) : word} ${rm(Math.abs(n))}`;
}

/** Money cell: "RM 1.88", or "Loss RM 0.40" for a negative amount. */
export const rmOrLoss = (n: number) => (Math.round(n * 100) < 0 ? `Loss ${rm(-n)}` : rm(n));

export const pct = (n: number | null, digits = 1) =>
  n === null ? "—" : `${n.toFixed(digits)}%`;

export const signedPct = (n: number, digits = 1) =>
  `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;

/** `value` vs `base` as a signed whole percent: "+9%", "−6%", "same". */
export function signedPctText(value: number, base: number): string {
  const p = Math.round((value / base - 1) * 100);
  return p === 0 ? "same" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
}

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

/** Largest price, pack size, quantity or yield a form accepts. */
export const MAX_INPUT = 1_000_000;

/** Warning for a field that must be a number above 0, or null if it is fine.
 *  `label` starts the sentence, e.g. "Selling price". */
export function positiveProblem(s: string, label: string): string | null {
  if (s.trim() === "") return `${label} is empty.`;
  const n = parseNum(s);
  if (n === null) return `${label} must be a number.`;
  if (n <= 0) return `${label} must be more than 0.`;
  if (n > MAX_INPUT) return `${label} is too large.`;
  return null;
}
