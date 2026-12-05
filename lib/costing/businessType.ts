import { demoState, franchiseDemoState } from "./demo";
import { settingsOf } from "./settings";
import type { BusinessType, CostingState } from "./types";

/**
 * Set the business type. If the data is still the untouched sample restaurant
 * and a franchise outlet is chosen, the sample outlet is shown instead
 * (nothing of the user's own is replaced; their settings are kept).
 */
export function withBusinessType(s: CostingState, bt: BusinessType): CostingState {
  const untouchedSample =
    s.products.length > 0 &&
    s.products.every((p) => p.demo) &&
    s.ingredients.every((i) => i.demo);
  const frSample = s.products.some((p) => p.id.startsWith("fr-"));
  if (bt === "franchise" && untouchedSample && !frSample) return { ...franchiseDemoState(), ...settingsOf(s), businessType: "franchise" };
  // Back to SME: swap the sample outlet (HQ prices) for the SME sample restaurant.
  if (bt === "sme" && untouchedSample && frSample) return { ...demoState(), ...settingsOf(s), businessType: "sme" };
  return { ...s, businessType: bt };
}
