"use client";

import Link from "next/link";
import { useState } from "react";
import type { BusinessType } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { BusinessTypePicker } from "./BusinessType";
import { useConfirm } from "./ConfirmDialog";
import { useDataActions } from "./useDataActions";

const KEY = "lakulaba.firstVisitNote.dismissed";

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * First visit on Home, in the app language:
 *  - until a business type is chosen: "What kind of shop do you run?" with
 *    SME / franchise outlet buttons (also changeable later on Products);
 *  - while every product is still the untouched example and the note has not
 *    been dismissed: the products shown are an example, not the visitor's own.
 * Rendered only after the costing state has loaded (client side), so reading
 * localStorage here can't cause a hydration mismatch.
 */
export default function FirstVisitNote({
  showExample,
  exampleKind,
  businessType,
  onChooseType,
}: {
  showExample: boolean;
  exampleKind: "restaurant" | "franchise";
  /** Undefined = not chosen yet. */
  businessType: BusinessType | undefined;
  onChooseType: (t: BusinessType) => void;
}) {
  const { t } = useI18n();
  const { ask, dialog } = useConfirm();
  const { resetAll } = useDataActions(ask);
  const [dismissed, setDismissed] = useState(wasDismissed);
  const askType = businessType === undefined;
  const example = showExample && !dismissed;
  if (!askType && !example) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      // Can't remember it: the note just hides for this visit.
    }
  }

  return (
    <aside
      aria-label={t("first.welcome")}
      className="flex flex-col gap-3 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm"
    >
      {askType && (
        <div className="flex flex-col gap-2">
          <p id="first-type-label" className="font-semibold">
            {t("first.askType")}
          </p>
          <BusinessTypePicker value={undefined} onChange={onChooseType} labelledBy="first-type-label" />
          <p className="text-xs text-muted">{t("first.changeLater")}</p>
        </div>
      )}
      {example && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p>
            {t(exampleKind === "franchise" ? "first.exampleFranchise" : "first.exampleRestaurant")} {t("first.clearPre")}{" "}
            <Link href="/settings" className="text-action text-sm">
              {t("first.clearLink")}
            </Link>{" "}
            {t("first.clearPost")}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => resetAll(dismiss)} className="btn btn-sm btn-danger">
              {t("first.startEmpty")}
            </button>
            <button type="button" onClick={dismiss} className="btn btn-sm">
              {t("first.gotIt")}
            </button>
          </div>
        </div>
      )}
      {dialog}
    </aside>
  );
}
