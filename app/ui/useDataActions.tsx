"use client";

import { demoState, franchiseDemoState } from "@/lib/costing/demo";
import { settingsOf } from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import type { CostingState } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { clearDraft } from "../products/productDraft";
import type { ConfirmOptions } from "./ConfirmDialog";

/** "Reset all data" and "Load sample data", shared by Products and Settings.
 *  Both ask first (in-app dialog) and keep the shop's settings. */
export function useDataActions(ask: (o: ConfirmOptions) => Promise<boolean>) {
  const { t } = useI18n();
  const { state, update } = useCostingState();

  /** Wipe all products and ingredients (saved as empty, so the starting menu
   *  does not come back on reload). Settings stay. */
  async function resetAll(after?: () => void) {
    const ok = await ask({
      title: t("pc.resetTitle"),
      body: t("pc.resetBody"),
      confirmLabel: t("pc.resetYes"),
      cancelLabel: t("common.cancel"),
      tone: "danger",
    });
    if (!ok) return;
    update((s): CostingState => ({ version: 1, products: [], ingredients: [], ...settingsOf(s) }));
    clearDraft();
    after?.();
  }

  /** Asks first only when the user has their own products or ingredients
   *  (anything not from a sample menu), since those would be replaced. The
   *  franchise sample also switches to franchise mode. */
  async function loadSample(kind: "restaurant" | "franchise", after?: () => void) {
    if (!state) return;
    const ownData = state.products.some((p) => !p.demo) || state.ingredients.some((i) => !i.demo);
    if (
      ownData &&
      !(await ask({
        title: t("pc.sampleTitle"),
        body: t("pc.sampleBody", { name: t(kind === "franchise" ? "pc.sampleFranchise" : "pc.sampleRestaurant") }),
        confirmLabel: t("pc.sampleYes"),
        cancelLabel: t("common.cancel"),
        tone: "danger",
      }))
    )
      return;
    update((s) =>
      kind === "franchise"
        ? { ...franchiseDemoState(), ...settingsOf(s), businessType: "franchise" }
        : { ...demoState(), ...settingsOf(s) },
    );
    clearDraft();
    after?.();
  }

  return { state, resetAll, loadSample };
}
