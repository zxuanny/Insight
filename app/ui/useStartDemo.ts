"use client";

import { finishOnboarding, startDemoSession } from "@/lib/auth/demo";
import { freshStart } from "@/lib/costing/businessType";
import { useCostingState } from "@/lib/costing/store";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { clearDraft } from "../products/productDraft";

/** "Continue with demo" / "Try the demo": always the untouched SME sample
 *  with default settings, whatever this browser held before. */
export function useStartDemo() {
  const { t } = useI18n();
  const { update } = useCostingState();
  return () => {
    update(() => freshStart("sme"));
    clearDraft();
    finishOnboarding();
    startDemoSession(t("login.demoEmail"));
  };
}
