import { convert, pricePerBaseUnit, type LineError } from "@/lib/costing/calc";
import type { Ingredient, Unit } from "@/lib/costing/types";
import type { Translate } from "@/lib/i18n/I18nProvider";
import { dayLabel } from "../ui/dates";

/** Round to the sen, half up (2.145 -> 2.15; plain toFixed gives 2.14
 *  because 2.145 is stored as 2.14499...). */
export const round2 = (n: number) => Math.sign(n) * (Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100);

export const rm = (n: number) => `RM ${round2(n).toFixed(2)}`;

const capital = (w: string) => w[0].toUpperCase() + w.slice(1);

/** "profit RM 1.88" or "loss RM 0.40" — never "profit RM -0.40". */
export function profitText(n: number, t: Translate, cap = false): string {
  const word = t(Math.round(n * 100) < 0 ? "money.loss" : "money.profit");
  return `${cap ? capital(word) : word} ${rm(Math.abs(n))}`;
}

/** Money cell: "RM 1.88", or "Loss RM 0.40" for a negative amount. */
export const rmOrLoss = (n: number, t: Translate) =>
  Math.round(n * 100) < 0 ? `${capital(t("money.loss"))} ${rm(-n)}` : rm(n);

/** Sen with thousands separators: "RM 3,201.29". Used throughout the report. */
export const rmFull = (n: number) =>
  `RM ${round2(n).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Whole ringgit with thousands separators: "RM 1,234". */
export const rm0 = (n: number) => `RM ${Math.round(n).toLocaleString("en-MY")}`;

/** "+RM 120" / "−RM 40" / "RM 0" (whole ringgit). */
export function signedRm0(n: number): string {
  const r = Math.round(n);
  return r === 0 ? "RM 0" : `${r > 0 ? "+" : "−"}RM ${Math.abs(r).toLocaleString("en-MY")}`;
}

export const pct = (n: number | null, digits = 1) =>
  n === null ? "—" : `${n.toFixed(digits)}%`;

export const signedPct = (n: number, digits = 1) =>
  `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;

/** `value` vs `base` as a signed whole percent: "+9%", "−6%", "same". */
export function signedPctText(value: number, base: number, t: Translate): string {
  const p = Math.round((value / base - 1) * 100);
  return p === 0 ? t("common.same") : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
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

export function shortDate(isoDay: string | null, lang: "en" | "ms" = "en"): string {
  return isoDay ? dayLabel(isoDay, lang) : "";
}

/** Parse a user-typed number; null if empty or invalid. */
export function parseNum(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(/^[^,.]*,[^,.]*$/.test(s) ? s.replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
}

/** Largest price, pack size, quantity or yield a form accepts. */
export const MAX_INPUT = 1_000_000;

/** Warning for a field that must be a number above 0, or null if it is fine.
 *  `label` starts the sentence, e.g. "Selling price". */
export function positiveProblem(s: string, label: string, t: Translate): string | null {
  if (s.trim() === "") return t("problem.empty", { label });
  const n = parseNum(s);
  if (n === null) return t("problem.nan", { label });
  if (n <= 0) return t("problem.positive", { label });
  if (n > MAX_INPUT) return t("problem.large", { label });
  return null;
}

/** Readable reason a recipe line can't be costed (see calc.lineCost). */
export function lineErrorText(e: LineError, t: Translate): string {
  switch (e.code) {
    case "deleted":
      return t("line.err.deleted");
    case "negative":
      return t("line.err.negative");
    case "pack":
      return t("line.err.pack");
    case "convert":
      return t("line.err.convert", { from: e.from, to: e.to });
  }
}
