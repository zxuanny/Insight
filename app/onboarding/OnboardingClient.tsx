"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { withBusinessType } from "@/lib/costing/businessType";
import { useCostingState } from "@/lib/costing/store";
import type { BusinessType } from "@/lib/costing/types";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import Preferences from "../ui/Preferences";
import Logo, { Wordmark } from "../ui/Logo";

const OPTIONS: { value: BusinessType; title: MessageKey; desc: MessageKey; icon: ReactNode }[] = [
  {
    value: "sme",
    title: "onboard.sme",
    desc: "onboard.smeDesc",
    icon: (
      <>
        <path d="M4.5 11v9h15v-9" />
        <path d="M3.5 9.5L5 4.5h14l1.5 5c0 1.3-1.1 2.3-2.4 2.3s-2.4-1-2.4-2.3c0 1.3-1.1 2.3-2.4 2.3h-.6c-1.3 0-2.4-1-2.4-2.3 0 1.3-1.1 2.3-2.4 2.3S3.5 10.8 3.5 9.5z" />
        <path d="M10 20v-4.5h4V20" />
      </>
    ),
  },
  {
    value: "franchise",
    title: "onboard.franchise",
    desc: "onboard.franchiseDesc",
    icon: (
      <>
        <circle cx="12" cy="5" r="2" />
        <circle cx="5.5" cy="19" r="2" />
        <circle cx="12" cy="19" r="2" />
        <circle cx="18.5" cy="19" r="2" />
        <path d="M12 7v10M5.5 17v-4.5h13V17" />
      </>
    ),
  },
];

/**
 * Step 2 of 2 after sign-up: SME or franchise. The choice is saved to the
 * costing state (the same field Settings changes), then Home opens.
 */
export default function OnboardingClient() {
  const { t } = useI18n();
  const router = useRouter();
  const { update } = useCostingState();
  const [choice, setChoice] = useState<BusinessType | undefined>(undefined);
  const labelId = useId();
  const hintId = `${labelId}-hint`;

  function onContinue() {
    if (!choice) return;
    update((s) => withBusinessType(s, choice));
    router.replace("/");
  }

  return (
    <div className="card w-full max-w-[600px] p-6 sm:p-8">
      <div className="mb-3.5 flex justify-end">
        <Preferences />
      </div>
      <div className="flex items-center gap-[11px]">
        <Logo size={52} cup />
        <Wordmark by={t("brand.by")} size={26} />
      </div>

      <p className="mt-6 text-[12.5px] font-bold text-amber-ink">{t("onboard.step")}</p>
      <h1 id={labelId} className="mt-1 font-display text-[1.625rem] font-bold leading-tight tracking-tight">
        {t("onboard.title")}
      </h1>
      <p className="mt-1.5 text-muted">{t("onboard.subtitle")}</p>

      <div role="radiogroup" aria-labelledby={labelId} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {OPTIONS.map((o) => {
          const on = choice === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setChoice(o.value)}
              className={`flex flex-col items-start gap-1 rounded-lg border p-4 text-left transition-colors ${
                on ? "border-crust bg-crust-soft ring-1 ring-crust" : "border-line-strong hover:bg-hover"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                width="26"
                height="26"
                aria-hidden="true"
                className="mb-2 text-crust"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {o.icon}
              </svg>
              <span className="text-base font-bold text-ink">{t(o.title)}</span>
              <span className="text-sm text-muted">{t(o.desc)}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onContinue}
        disabled={!choice}
        aria-describedby={choice ? undefined : hintId}
        className="btn btn-primary mt-5 w-full"
      >
        {t("onboard.continue")}
      </button>
      {!choice && (
        <p id={hintId} className="mt-2.5 text-center text-[12.5px] text-muted">
          {t("onboard.hint")}
        </p>
      )}
    </div>
  );
}
