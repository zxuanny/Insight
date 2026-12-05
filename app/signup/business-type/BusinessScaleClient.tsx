"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";
import { getSignup, getSignupServer, subscribeEmail } from "@/lib/auth/account";
import { finishAccountSetup } from "@/lib/costing/cloud";
import type { BusinessType } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/dictionary";
import Logo, { Wordmark } from "../../ui/Logo";
import Preferences from "../../ui/Preferences";
import { clearDraft } from "../../products/productDraft";

const OPTIONS: { value: BusinessType; title: MessageKey; label: MessageKey; desc: MessageKey }[] = [
  { value: "sme", title: "bs.smeTitle", label: "bs.smeLabel", desc: "bs.smeDesc" },
  { value: "franchise", title: "bs.frTitle", label: "bs.frLabel", desc: "bs.frDesc" },
];

/** One small restaurant / local shop with an awning. */
function ShopIcon() {
  return (
    <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M9 20v19h30V20" />
      <path d="M6 20l4-10h28l4 10z" />
      <path d="M6 20q3 4 6.5 0 3 4 6 0 3 4 5.5 0 3 4 6 0 3 4 6.5 0 3 4 6 0" />
      <path d="M20 39V29h8v10" />
      <path d="M13 26h4v4h-4zM31 26h4v4h-4z" />
    </svg>
  );
}

/** Several matching outlets of one brand. */
function OutletsIcon() {
  const shop = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M3 9v11h16V9" />
      <path d="M1.5 9l2-5h15l2 5z" />
      <path d="M9 20v-5h4v5" />
    </g>
  );
  return (
    <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      {shop(2, 20, 0.8)}
      {shop(30, 20, 0.8)}
      {shop(13, 8, 1)}
      <path d="M10 42h28" />
    </svg>
  );
}

/**
 * Step 2 of sign-up: SME or franchise (fixed for the account), then how to
 * start: the example menu for that type, or an empty menu. Saved to the
 * account by finishAccountSetup.
 */
export default function BusinessScaleClient() {
  const { t } = useI18n();
  const router = useRouter();
  const signup = useSyncExternalStore(subscribeEmail, getSignup, getSignupServer);
  const [choice, setChoice] = useState<BusinessType | null>(null);
  const [busy, setBusy] = useState<"example" | "empty" | null>(null);
  const [saveErr, setSaveErr] = useState(false);
  const titleId = useId();
  const hintId = useId();
  const startId = useId();

  async function start(kind: "example" | "empty") {
    if (!choice || busy) return;
    setSaveErr(false);
    setBusy(kind);
    const r = await finishAccountSetup(choice, kind, signup?.restaurantName).catch(() => "error" as const);
    setBusy(null);
    if (r === "error") {
      setSaveErr(true);
      return;
    }
    clearDraft();
    router.replace("/");
  }

  return (
    <div className="card w-full max-w-[760px] p-6 sm:p-8">
      {/* On narrow phones the buttons drop to their own line instead of widening the page. */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-[11px]">
          <Logo size={44} />
          <Wordmark by={t("brand.by")} size={22} />
        </span>
        <span className="ml-auto">
          <Preferences />
        </span>
      </div>

      <p className="mt-2 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("bs.step")}</p>
      <h1 id={titleId} className="mt-1 font-display text-[1.625rem] font-bold leading-tight tracking-tight">
        {t("bs.title")}
      </h1>
      <p className="mt-1.5 text-muted">{t("bs.subtitle")}</p>
      {signup && (
        <p className="mt-2 text-sm">{t("bs.hello", { name: signup.fullName, restaurant: signup.restaurantName })}</p>
      )}

      <fieldset className="mt-5" aria-describedby={hintId}>
        <legend className="sr-only">{t("bs.optionsLabel")}</legend>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {OPTIONS.map((o) => {
            const on = choice === o.value;
            return (
              <label
                key={o.value}
                className={`relative flex cursor-pointer flex-col gap-2 rounded-[10px] border-2 p-5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crust ${
                  on ? "border-crust bg-crust-soft" : "border-line-strong bg-surface hover:bg-hover"
                }`}
              >
                <input
                  type="radio"
                  name="business-scale"
                  value={o.value}
                  checked={on}
                  onChange={() => setChoice(o.value)}
                  className="sr-only"
                />
                <span className="flex items-start justify-between gap-3">
                  <span className={on ? "text-crust" : "text-muted"}>{o.value === "sme" ? <ShopIcon /> : <OutletsIcon />}</span>
                  <span
                    aria-hidden="true"
                    className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${
                      on ? "border-crust bg-crust text-on-crust" : "border-line-strong bg-surface"
                    }`}
                  >
                    {on && (
                      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3.5 8.5l3 3 6-7" />
                      </svg>
                    )}
                  </span>
                </span>
                <span className="font-display text-xl font-bold">{t(o.title)}</span>
                <span className="text-sm font-semibold text-ink">{t(o.label)}</span>
                <span className="text-sm text-muted">{t(o.desc)}</span>
                {on && <span className="text-xs font-semibold text-crust">{t("bs.selected")}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <p id={hintId} className="mt-4 text-[13px] text-muted">
        {choice ? t("bs.fixedLater") : t("bs.pickFirst")}
      </p>

      {choice && (
        <section className="mt-6 border-t border-line pt-5" aria-labelledby={startId}>
          <h2 id={startId} className="text-lg font-semibold">
            {t("bs.startTitle")}
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button type="button" className="btn btn-primary min-h-12 w-full flex-col !items-start gap-0.5 py-3 text-left" disabled={!!busy} aria-busy={busy === "example"} onClick={() => start("example")}>
              <span>{busy === "example" ? t("auth.busy") : t("bs.startExample")}</span>
              <span className="text-xs font-normal opacity-90">{t(choice === "franchise" ? "bs.startExampleFr" : "bs.startExampleSme")}</span>
            </button>
            <button type="button" className="btn min-h-12 w-full flex-col !items-start gap-0.5 py-3 text-left" disabled={!!busy} aria-busy={busy === "empty"} onClick={() => start("empty")}>
              <span>{busy === "empty" ? t("auth.busy") : t("bs.startEmpty")}</span>
              <span className="text-xs font-normal text-muted">{t("bs.startEmptyDesc")}</span>
            </button>
          </div>
          {saveErr && (
            <p role="alert" className="mt-3 text-sm text-loss">
              {t("auth.errSave")}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
