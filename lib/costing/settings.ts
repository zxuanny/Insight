import type { CostingState, NotifyPrefs, PricingStrategy, RoundingStep } from "./types";

/** Settings-page values that belong to the shop, not to its products: they
 *  survive "Reset all data" and "Load sample data". */
export const DEFAULT_WARN_POINTS = 5;
export const WARN_MIN = 1;
export const WARN_MAX = 30;
export const DEFAULT_ROUNDING: RoundingStep = 0.1;
export const ROUNDING_STEPS: readonly RoundingStep[] = [0.1, 0.5];
export const TEXT_MAX = 200;

export const isValidWarn = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= WARN_MIN && n <= WARN_MAX;

export const isRoundingStep = (n: unknown): n is RoundingStep => n === 0.1 || n === 0.5;

export const warnPoints = (s: Pick<CostingState, "warnPoints">) =>
  isValidWarn(s.warnPoints) ? s.warnPoints : DEFAULT_WARN_POINTS;

/** Strategy for suggested prices. Older saved data only has a rounding step,
 *  which maps to "round" (RM 0.50) or "target" (RM 0.10). */
export const pricingStrategy = (s: Pick<CostingState, "pricingStrategy" | "roundingStep">): PricingStrategy =>
  s.pricingStrategy ?? (s.roundingStep === 0.5 ? "round" : "target");

export const roundingStep = (s: Pick<CostingState, "pricingStrategy" | "roundingStep">): RoundingStep =>
  pricingStrategy(s) === "round" ? 0.5 : DEFAULT_ROUNDING;

/** Points added to the margin target when working out a suggested price. */
export const CUSHION_PTS = 5;

/** The margin a suggested price should reach: the target, plus the cushion
 *  when that strategy is chosen (never above the allowed maximum). */
export function pricingTarget(s: Pick<CostingState, "pricingStrategy" | "roundingStep">, target: number): number {
  return pricingStrategy(s) === "cushion" ? Math.min(94, target + CUSHION_PTS) : target;
}

const NOTIFY_DEFAULT: Required<NotifyPrefs> = { lowMargin: true, ingCost: true, belowTarget: true, reminder: false };

/** Whether an in-app alert is switched on (defaults: all on except the weekly reminder). */
export const notifyOn = (s: Pick<CostingState, "notify">, key: keyof NotifyPrefs): boolean =>
  s.notify?.[key] ?? NOTIFY_DEFAULT[key];

export type Settings = Pick<
  CostingState,
  | "targetMarginPct"
  | "businessType"
  | "shopName"
  | "address"
  | "openingHours"
  | "warnPoints"
  | "roundingStep"
  | "pricingStrategy"
  | "phone"
  | "bizHours"
  | "profile"
  | "notify"
>;

/** Just the settings of a state (for keeping them across a data reset). */
export function settingsOf(s: CostingState): Settings {
  return {
    targetMarginPct: s.targetMarginPct,
    businessType: s.businessType,
    shopName: s.shopName,
    address: s.address,
    openingHours: s.openingHours,
    warnPoints: s.warnPoints,
    roundingStep: s.roundingStep,
    pricingStrategy: s.pricingStrategy,
    phone: s.phone,
    bizHours: s.bizHours,
    profile: s.profile,
    notify: s.notify,
  };
}

/** "07:00 - 18:00 · Mon, Tue …" or "… · every day". Null when no hours were set. */
export function hoursText(
  h: CostingState["bizHours"],
  dayNames: readonly string[],
  everyDay: string,
): string | null {
  if (!h) return null;
  const on = dayNames.filter((_, i) => h.days[i]);
  return `${h.open} - ${h.close} · ${on.length === 7 ? everyDay : on.join(", ")}`;
}
