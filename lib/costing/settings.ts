import type { CostingState, RoundingStep } from "./types";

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

export const roundingStep = (s: Pick<CostingState, "roundingStep">): RoundingStep =>
  isRoundingStep(s.roundingStep) ? s.roundingStep : DEFAULT_ROUNDING;

export type Settings = Pick<
  CostingState,
  "targetMarginPct" | "businessType" | "shopName" | "address" | "openingHours" | "warnPoints" | "roundingStep"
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
  };
}
