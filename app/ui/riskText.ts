import { RISK_SHOCK_PCT, type RiskReason } from "@/lib/costing/calc";
import type { useI18n } from "@/lib/i18n/I18nProvider";

type T = ReturnType<typeof useI18n>["t"];

/** One risk reason in plain words. */
export function riskText(r: RiskReason, t: T): string {
  if (r.kind === "near") {
    const points = r.points.toFixed(1);
    return points === "0.0" || points === "-0.0" ? t("risk.atTarget") : t("risk.near", { points });
  }
  if (r.kind === "shock") {
    // Rounded down, so a margin just under the target never reads as on it.
    const margin = `${(Math.floor(r.marginAfter * 10) / 10).toFixed(1)}%`;
    return t("risk.shock", { name: r.ingredient, rise: RISK_SHOCK_PCT, margin });
  }
  return t("risk.market", { name: r.ingredient, pct: r.risePct.toFixed(1) });
}
