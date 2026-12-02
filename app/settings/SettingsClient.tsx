"use client";

import { useId, useState, type ReactNode } from "react";
import { marginTarget } from "@/lib/costing/calc";
import {
  ROUNDING_STEPS,
  TEXT_MAX,
  WARN_MAX,
  WARN_MIN,
  isValidWarn,
  roundingStep,
  warnPoints,
} from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import type { BusinessType, CostingState, RoundingStep } from "@/lib/costing/types";
import { translate } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { parseNum } from "../products/format";
import TargetSetting from "../products/TargetSetting";
import { BusinessTypePicker, HqNote } from "../ui/BusinessType";
import { useConfirm } from "../ui/ConfirmDialog";
import LanguageSwitch from "../ui/LanguageSwitch";
import { useDataActions } from "../ui/useDataActions";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card p-5 sm:p-6">
      <h2 id={id} className="section-title mb-4">
        {title}
      </h2>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

/** A text setting, saved when the field loses focus or on Enter (single line). */
function TextSetting({
  label,
  value,
  onSave,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    const v = draft.trim();
    if (v !== value) onSave(v);
    setDraft(v);
  };
  return (
    <label className="field-label max-w-xl">
      {label}
      {multiline ? (
        <textarea
          className="field"
          rows={2}
          maxLength={TEXT_MAX}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <input
          className="field"
          maxLength={TEXT_MAX}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
      )}
    </label>
  );
}

/** Warning threshold, in percentage points. Same rule as the margin target:
 *  only a valid value is saved; a bad one goes back with a short note. */
function WarnSetting({ value, onSave }: { value: number; onSave: (n: number) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(String(value));
  const [rejected, setRejected] = useState<string | null>(null);
  const id = useId();
  const n = parseNum(draft);
  const valid = n !== null && isValidWarn(n);
  const message = !valid
    ? `${t("set.warnRange", { min: WARN_MIN, max: WARN_MAX })} ${t("set.warnStill", { value })}`
    : rejected
      ? `${t("set.warnNotSaved", { text: rejected })} ${t("set.warnStill", { value })}`
      : null;
  const commit = () => {
    if (valid && n !== value) onSave(n);
  };
  return (
    <div className="max-w-xl">
      <label className="field-label">
        {t("set.warn")}
        <input
          className="field w-24 text-right"
          inputMode="decimal"
          value={draft}
          aria-invalid={!valid}
          aria-describedby={`${id}-help${message ? ` ${id}-err` : ""}`}
          onChange={(e) => {
            setDraft(e.target.value);
            setRejected(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
          onBlur={() => {
            if (valid) commit();
            else {
              setRejected(draft);
              setDraft(String(value));
            }
          }}
        />
      </label>
      <p id={`${id}-help`} className="mt-1.5 text-xs text-muted">
        {t("set.warnHelp")}
      </p>
      {message && (
        <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-loss">
          {message}
        </p>
      )}
    </div>
  );
}

function Loaded({ state, onReset, resetMsg }: { state: CostingState; onReset: (msg: string) => void; resetMsg: string | null }) {
  const { t, setLang } = useI18n();
  const { update } = useCostingState();
  const { ask, dialog } = useConfirm();
  const { resetAll, loadSample } = useDataActions(ask);
  const set = (patch: Partial<CostingState>) => update((s) => ({ ...s, ...patch }));
  const step = roundingStep(state);
  const hasData = state.products.length > 0 || state.ingredients.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <Section id="set-business" title={t("set.business")}>
        <TextSetting
          label={t("set.shopName")}
          value={state.shopName ?? ""}
          placeholder={t("set.shopNamePh")}
          onSave={(v) => set({ shopName: v || undefined })}
        />
        <div className="flex flex-col gap-2">
          <p id="set-biztype" className="field-label">
            {t("set.bizType")}
          </p>
          <BusinessTypePicker
            value={state.businessType ?? "sme"}
            onChange={(b: BusinessType) => set({ businessType: b })}
            labelledBy="set-biztype"
          />
          {state.businessType === "franchise" ? (
            <HqNote />
          ) : (
            <p className="text-xs text-muted">{t("pc.smeNote")}</p>
          )}
        </div>
        <TextSetting
          label={t("set.address")}
          value={state.address ?? ""}
          multiline
          onSave={(v) => set({ address: v || undefined })}
        />
        <TextSetting
          label={t("set.hours")}
          value={state.openingHours ?? ""}
          placeholder={t("set.hoursPh")}
          onSave={(v) => set({ openingHours: v || undefined })}
        />
      </Section>

      <Section id="set-profit" title={t("set.profit")}>
        <p className="-mt-2 text-sm text-muted">{t("set.profitHelp")}</p>
        <div>
          <TargetSetting value={marginTarget(state)} onChange={(pct) => set({ targetMarginPct: pct })} />
        </div>
        <WarnSetting value={warnPoints(state)} onSave={(n) => set({ warnPoints: n })} />
        <div className="flex flex-col gap-2">
          <p id="set-rounding" className="field-label">
            {t("set.rounding")}
          </p>
          <div className="inline-flex w-fit overflow-hidden rounded-md border border-line-strong" role="group" aria-labelledby="set-rounding">
            {ROUNDING_STEPS.map((r: RoundingStep) => (
              <button
                key={r}
                type="button"
                aria-pressed={step === r}
                onClick={() => set({ roundingStep: r })}
                className={`min-h-10 px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  step === r ? "bg-crust text-white" : "bg-surface text-ink hover:bg-crust-soft"
                }`}
              >
                {t(r === 0.1 ? "set.round10" : "set.round50")}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{t("set.roundingHelp")}</p>
        </div>
      </Section>

      <Section id="set-language" title={t("set.language")}>
        <div className="flex flex-col gap-2">
          <div>
            <LanguageSwitch />
          </div>
          <p className="text-xs text-muted">{t("set.languageHelp")}</p>
        </div>
      </Section>

      <Section id="set-data" title={t("set.data")}>
        <p className="max-w-2xl text-sm text-muted">{t("set.dataWhere")}</p>
        <p className="-mt-2 text-xs text-muted">{t("set.keeps")}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => loadSample("bakery")}>
            {t("set.loadBakery")}
          </button>
          <button type="button" className="btn" onClick={() => loadSample("franchise")}>
            {t("set.loadFranchise")}
          </button>
          {hasData && (
            <button type="button" className="btn btn-danger" onClick={() => resetAll()}>
              {t("set.reset")}
            </button>
          )}
        </div>
      </Section>
      <div className="flex flex-col items-start gap-2 border-t border-line pt-5">
        <button
          type="button"
          className="btn"
          onClick={async () => {
            const ok = await ask({
              title: t("set.resetSettingsTitle"),
              body: t("set.resetSettingsBody", { target: marginTarget(state) }),
              confirmLabel: t("set.resetSettingsYes"),
              cancelLabel: t("common.cancel"),
              tone: "danger",
            });
            if (!ok) return;
            // Back to a fresh install's settings. Products and ingredients stay.
            update((s) => ({
              ...s,
              shopName: undefined,
              address: undefined,
              openingHours: undefined,
              businessType: undefined,
              targetMarginPct: undefined,
              warnPoints: undefined,
              roundingStep: undefined,
            }));
            setLang("en");
            // The language goes back to English too, so the message is in English.
            onReset(translate("en", "set.resetDone"));
          }}
        >
          {t("set.resetSettings")}
        </button>
        <p className="text-xs text-muted">{t("set.resetSettingsHelp")}</p>
        <p role="status" className="text-sm text-gain-strong empty:hidden">
          {resetMsg}
        </p>
      </div>
      {dialog}
    </div>
  );
}

export default function SettingsClient() {
  const { t } = useI18n();
  const { state } = useCostingState();
  // Bumped after a settings reset so every field shows the default again.
  const [resetKey, setResetKey] = useState(0);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="page-title">{t("set.title")}</h1>
        <p className="mt-2 text-muted">{t("set.sub")}</p>
      </div>
      {state ? (
        <Loaded
          key={resetKey}
          state={state}
          resetMsg={resetMsg}
          onReset={(msg) => {
            setResetMsg(msg);
            setResetKey((k) => k + 1);
          }}
        />
      ) : <p className="text-sm text-muted">{t("common.loading")}</p>}
    </div>
  );
}
