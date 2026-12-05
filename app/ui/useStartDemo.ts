"use client";

import { finishOnboarding, startDemoSession } from "@/lib/auth/demo";
import { freshStart } from "@/lib/costing/businessType";
import { detachAccount } from "@/lib/costing/cloud";
import { useCostingState } from "@/lib/costing/store";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { clearDraft } from "../products/productDraft";

/** "Continue with demo" / "Try the demo": always the untouched SME sample
 *  with default settings, whatever this browser held before. A signed-in
 *  account is detached first, so the demo is never saved into it. */
export function useStartDemo() {
  const { t } = useI18n();
  const { update } = useCostingState();
  return async () => {
    await detachAccount();
    update(() => freshStart("sme"));
    clearDraft();
    finishOnboarding();
    startDemoSession(t("login.demoEmail"));
  };
}
