"use client";

import { useEffect, useRef } from "react";
import { costAll, isOutlier } from "@/lib/costing/calc";
import { notifyOn } from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { marginTarget } from "@/lib/costing/calc";
import { useToast } from "./ui/Toast";

/**
 * "Low profit margin alerts": when a change (a price, an ingredient cost)
 * pushes a product that was fine below the margin target, a message says so.
 * Switched on or off in Settings > Notifications. The first load and a swap
 * of the whole menu (sample data, reset) never alert.
 */
export default function AlertWatcher() {
  const { t } = useI18n();
  const toast = useToast();
  const { state } = useCostingState();
  const before = useRef<{ all: Set<string>; below: Set<string> } | null>(null);

  useEffect(() => {
    if (!state) return;
    const belowNow = costAll(state).filter((c) => c.lowMargin && !isOutlier(c));
    const prev = before.current;
    if (prev && notifyOn(state, "lowMargin")) {
      const fresh = belowNow.filter((c) => prev.all.has(c.productId) && !prev.below.has(c.productId));
      if (fresh.length > 0) {
        const names = fresh.slice(0, 2).map((c) => c.name).join(", ") + (fresh.length > 2 ? ` +${fresh.length - 2}` : "");
        toast(t("alert.low", { names, target: marginTarget(state) }), "err");
      }
    }
    before.current = {
      all: new Set(state.products.map((p) => p.id)),
      below: new Set(belowNow.map((c) => c.productId)),
    };
  }, [state, t, toast]);

  return null;
}
