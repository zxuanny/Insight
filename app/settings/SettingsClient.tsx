"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { MIN_PASSWORD, getEmailServerSnapshot, getEmailSnapshot, getSessionAt, subscribeEmail } from "@/lib/auth/account";
import { withBusinessType } from "@/lib/costing/businessType";
import { AUTH_ERR, authErrorKind, getAccount, getAccountServer, signOutAll, subscribeAccount } from "@/lib/costing/cloud";
import { supabaseBrowser } from "@/lib/supabase/client";
import { costAll, marginTarget, priceForTargetMargin } from "@/lib/costing/calc";
import {
  TEXT_MAX,
  WARN_MAX,
  WARN_MIN,
  isValidWarn,
  notifyOn,
  pricingStrategy,
  pricingTarget,
  roundingStep,
  warnPoints,
} from "@/lib/costing/settings";
import { useCostingState } from "@/lib/costing/store";
import type { BizHours, BusinessType, CostingState, NotifyPrefs, PricingStrategy, Profile } from "@/lib/costing/types";
import { translate, type MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { dateLocale } from "../ui/dates";
import { parseNum, pct, rm } from "../products/format";
import TargetSetting from "../products/TargetSetting";
import { BusinessTypePicker, HqNote } from "../ui/BusinessType";
import { useConfirm } from "../ui/ConfirmDialog";
import { useToast } from "../ui/Toast";
import { useDataActions } from "../ui/useDataActions";

const PHONE_RE = /^\+?[0-9][0-9\s-]{6,16}[0-9]$/;
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DEFAULT_HOURS: BizHours = { open: "08:00", close: "18:00", days: [true, true, true, true, true, true, true] };
const STRATEGIES: PricingStrategy[] = ["target", "round", "cushion"];
const NOTIFY_KEYS = ["lowMargin", "ingCost", "belowTarget", "reminder"] as const;

type Update = (fn: (s: CostingState) => CostingState) => void;

type TabId = "profile" | "business" | "language" | "profit" | "notif" | "security";
const TABS: { id: TabId; label: MessageKey; icon: ReactNode }[] = [
  { id: "profile", label: "set.tabProfile", icon: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5" /></> },
  { id: "business", label: "set.tabBusiness", icon: <path d="M4 20.5V9l8-5 8 5v11.5M9 20.5v-6h6v6M3 20.5h18" /> },
  { id: "language", label: "set.tabLanguage", icon: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.4 3.4 5.3 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.3-3.4-8.5S9.6 5.9 12 3.5z" /></> },
  { id: "profit", label: "set.tabProfit", icon: <><path d="M18 6L6 18" /><circle cx="7.5" cy="7.5" r="2.2" /><circle cx="16.5" cy="16.5" r="2.2" /></> },
  { id: "notif", label: "set.tabNotif", icon: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4" /> },
  { id: "security", label: "set.tabSecurity", icon: <><path d="M12 3.5l7 2.8v5.4c0 4.3-2.9 7.4-7 8.8-4.1-1.4-7-4.5-7-8.8V6.3z" /><path d="M9 12l2.2 2.2L15.2 10" /></> },
];

function SvgIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      {children}
    </svg>
  );
}

/** Heading, a short line under it and optional buttons (prototype .sechead). */
function SecHead({ title, sub, buttons }: { title: string; sub: string; buttons?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3.5">
      <div>
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <p className="mt-1 text-[13.5px] text-muted">{sub}</p>
      </div>
      {buttons && <div className="flex flex-wrap gap-2.5">{buttons}</div>}
    </div>
  );
}

function ErrList({ keys }: { keys: MessageKey[] }) {
  const { t } = useI18n();
  if (keys.length === 0) return null;
  return (
    <ul role="alert" className="mt-3 list-disc rounded-lg bg-loss-soft py-2.5 pl-8 pr-3.5 text-sm text-loss">
      {keys.map((k) => (
        <li key={k}>{t(k)}</li>
      ))}
    </ul>
  );
}

const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0] ?? "?").charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : "")).toUpperCase();
};

/** Edit / Cancel / Save buttons shared by Profile and Business. */
function EditButtons({
  editing,
  editLabel,
  onEdit,
  onCancel,
  onSave,
}: {
  editing: boolean;
  editLabel: string;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  return editing ? (
    <>
      <button type="button" className="btn" onClick={onCancel}>
        {t("common.cancel")}
      </button>
      <button type="button" className="btn btn-primary" onClick={onSave}>
        {t("set.saveChanges")}
      </button>
    </>
  ) : (
    <button type="button" className="btn" onClick={onEdit}>
      {editLabel}
    </button>
  );
}

// ---------------------------------------------------------------- Profile
function ProfileTab({ state, update }: { state: CostingState; update: Update }) {
  const { t } = useI18n();
  const toast = useToast();
  const savedEmail = useSyncExternalStore(subscribeEmail, getEmailSnapshot, getEmailServerSnapshot);
  const saved: Profile = state.profile ?? { name: "", email: savedEmail ?? "", title: "", phone: "" };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Profile>(saved);
  const [errs, setErrs] = useState<MessageKey[]>([]);
  const d = editing ? draft : saved;

  function validate(x: Profile): MessageKey[] {
    const e: MessageKey[] = [];
    const n = x.name.trim().length;
    if (n < 2 || n > 80) e.push("set.eName");
    if (!EMAIL_RE.test(x.email.trim()) || x.email.length > 120) e.push("set.eEmail");
    if (x.title.length > 60) e.push("set.eTitle");
    if (x.phone.trim() && !PHONE_RE.test(x.phone.trim())) e.push("set.ePhone");
    return e;
  }
  function save() {
    const e = validate(draft);
    setErrs(e);
    if (e.length) return;
    update((s) => ({
      ...s,
      profile: { name: draft.name.trim(), email: draft.email.trim(), title: draft.title.trim(), phone: draft.phone.trim() },
    }));
    setEditing(false);
    toast(t("set.nProfile"));
  }
  const field = (key: keyof Profile, label: string, props: Record<string, string> = {}) => (
    <label className="field-label text-[13.5px]">
      {label}
      <input
        className={`field ${editing ? "" : "!border-transparent !bg-cream"}`}
        value={d[key]}
        readOnly={!editing}
        maxLength={key === "name" ? 80 : key === "email" ? 120 : key === "title" ? 60 : 24}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        {...props}
      />
    </label>
  );
  return (
    <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("set.tabProfile")}>
      <SecHead
        title={t("set.tabProfile")}
        sub={t("set.profileSub")}
        buttons={
          <EditButtons
            editing={editing}
            editLabel={t("set.editProfile")}
            onEdit={() => {
              setDraft(saved);
              setErrs([]);
              setEditing(true);
            }}
            onCancel={() => {
              setEditing(false);
              setErrs([]);
            }}
            onSave={save}
          />
        }
      />
      <div className="mb-[18px] flex items-center gap-3.5">
        <span aria-hidden="true" className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-crust text-lg font-semibold text-on-crust">
          {initials(saved.name || saved.email)}
        </span>
        <div>
          <p className="text-[17px] font-semibold">{saved.name || "—"}</p>
          <p className="text-muted">{saved.title}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-[18px] gap-y-3.5 max-[760px]:grid-cols-1">
        {field("name", t("set.fName"), { autoComplete: "name" })}
        {field("email", t("set.fEmail"), { type: "email", autoComplete: "email" })}
        {field("title", t("set.fTitle"))}
        {field("phone", t("set.fPhone"), { inputMode: "tel", placeholder: t("set.phonePh"), autoComplete: "tel" })}
      </div>
      {editing && <ErrList keys={errs} />}
    </section>
  );
}

// --------------------------------------------------------------- Business
type BizDraft = { name: string; type: BusinessType; address: string; phone: string; hours: BizHours };

function BusinessTab({ state, update }: { state: CostingState; update: Update }) {
  const { t } = useI18n();
  const toast = useToast();
  const saved: BizDraft = {
    name: state.shopName ?? "",
    type: state.businessType ?? "sme",
    address: state.address ?? "",
    phone: state.phone ?? "",
    hours: state.bizHours ?? DEFAULT_HOURS,
  };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BizDraft>(saved);
  const [errs, setErrs] = useState<MessageKey[]>([]);
  const d = editing ? draft : saved;
  const typeId = useId();
  // Real accounts: the business type was fixed at sign-up.
  const account = useSyncExternalStore(subscribeAccount, getAccount, getAccountServer);

  function validate(x: BizDraft): MessageKey[] {
    const e: MessageKey[] = [];
    const n = x.name.trim().length;
    if (n > 0 && (n < 2 || n > 80)) e.push("set.eBizName");
    if (x.address.length > TEXT_MAX) e.push("set.eAddr");
    if (x.phone.trim() && !PHONE_RE.test(x.phone.trim())) e.push("set.ePhone");
    if (!/^\d{2}:\d{2}$/.test(x.hours.open) || !/^\d{2}:\d{2}$/.test(x.hours.close) || x.hours.open === x.hours.close) e.push("set.eHours");
    if (!x.hours.days.some(Boolean)) e.push("set.eDays");
    return e;
  }
  function save() {
    const e = validate(draft);
    setErrs(e);
    if (e.length) return;
    update((s) => ({
      // Swaps in the matching sample (HQ prices or not) while the sample is untouched.
      ...withBusinessType(s, draft.type),
      shopName: draft.name.trim() || undefined,
      address: draft.address.trim() || undefined,
      phone: draft.phone.trim() || undefined,
      bizHours: draft.hours,
      openingHours: undefined,
    }));
    setEditing(false);
    toast(t("set.nBiz"));
  }
  const ro = editing ? "" : "!border-transparent !bg-cream";
  return (
    <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("set.tabBusiness")}>
      <SecHead
        title={t("set.tabBusiness")}
        sub={t("set.bizSub")}
        buttons={
          <EditButtons
            editing={editing}
            editLabel={t("set.editBiz")}
            onEdit={() => {
              setDraft(saved);
              setErrs([]);
              setEditing(true);
            }}
            onCancel={() => {
              setEditing(false);
              setErrs([]);
            }}
            onSave={save}
          />
        }
      />
      <div className="grid grid-cols-2 gap-x-[18px] gap-y-3.5 max-[760px]:grid-cols-1">
        <label className="field-label text-[13.5px]">
          {t("set.shopName")}
          <input className={`field ${ro}`} maxLength={80} readOnly={!editing} value={d.name} placeholder={t("set.shopNamePh")} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <div className="field-label text-[13.5px]">
          <span id={typeId}>{t("set.bizType")}</span>
          {editing && !account ? (
            <BusinessTypePicker value={d.type} onChange={(b) => setDraft({ ...draft, type: b })} labelledBy={typeId} />
          ) : (
            <input className={`field ${account ? "!border-transparent !bg-cream" : ro}`} readOnly aria-labelledby={typeId} value={t(d.type === "sme" ? "biz.sme" : "biz.franchise")} />
          )}
          {account && <span className="text-xs font-normal text-muted">{t("set.bizTypeFixed")}</span>}
        </div>
        <label className="field-label col-span-full text-[13.5px]">
          {t("set.address")}
          <input className={`field ${ro}`} maxLength={TEXT_MAX} readOnly={!editing} value={d.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} autoComplete="street-address" />
        </label>
        <label className="field-label text-[13.5px]">
          {t("set.bPhone")}
          <input className={`field ${ro}`} inputMode="tel" maxLength={24} readOnly={!editing} value={d.phone} placeholder={t("set.phonePh")} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
        </label>
        <div className="col-span-full">
          <p className="field-label mb-1.5 text-[13.5px]">{t("set.bHours")}</p>
          <div className="flex flex-wrap items-end gap-3.5">
            {(["open", "close"] as const).map((k) => (
              <label key={k} className="field-label w-[150px] text-[13.5px]">
                {t(k === "open" ? "set.bOpen" : "set.bClose")}
                <input
                  type="time"
                  className={`field ${ro}`}
                  readOnly={!editing}
                  value={d.hours[k]}
                  onChange={(e) => setDraft({ ...draft, hours: { ...draft.hours, [k]: e.target.value } })}
                />
              </label>
            ))}
          </div>
        </div>
        <div className="col-span-full">
          <p className="field-label mb-1.5 text-[13.5px]">{t("set.bDays")}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("set.bDays")}>
            {DAYS.map((k, i) => (
              <button
                key={k}
                type="button"
                disabled={!editing}
                aria-pressed={!!d.hours.days[i]}
                onClick={() => setDraft({ ...draft, hours: { ...draft.hours, days: draft.hours.days.map((v, j) => (j === i ? !v : v)) } })}
                className={`min-h-[38px] min-w-12 rounded-lg border px-3 text-[13.5px] font-semibold max-[760px]:min-h-11 ${
                  d.hours.days[i] ? "border-crust bg-crust text-on-crust" : "border-line-strong bg-surface text-muted"
                } disabled:cursor-default`}
              >
                {t(`d.${k}` as "d.mon")}
              </button>
            ))}
          </div>
        </div>
      </div>
      {d.type === "franchise" && (
        <div className="mt-3">
          <HqNote />
        </div>
      )}
      {editing && <ErrList keys={errs} />}
    </section>
  );
}

// --------------------------------------------------------------- Language
function LanguageTab() {
  const { t, lang, setLang } = useI18n();
  const toast = useToast();
  return (
    <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("set.tabLanguage")}>
      <SecHead title={t("set.tabLanguage")} sub={t("set.langSub")} />
      <div className="grid grid-cols-2 gap-3 max-[760px]:grid-cols-1" role="group" aria-label={t("lang.label")}>
        {(["en", "ms"] as const).map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            aria-pressed={lang === l}
            onClick={() => {
              setLang(l);
              toast(translate(l, "set.nLang"));
            }}
            className={`block min-h-11 rounded-[10px] border-[1.5px] px-4 py-3.5 text-left ${
              lang === l ? "border-crust bg-crust-soft" : "border-line-strong bg-surface hover:bg-hover"
            }`}
          >
            <b className="block text-base">{l === "en" ? "English" : "Bahasa Melayu"}</b>
            <span className="mt-0.5 block text-[13.5px] text-muted">{translate(l, l === "en" ? "set.langEnDesc" : "set.langMsDesc")}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- Profit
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
    <div>
      <label className="field-label text-[13.5px]">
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
      <p id={`${id}-help`} className="mt-1.5 text-[13px] text-muted">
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

function ProfitTab({ state, update }: { state: CostingState; update: Update }) {
  const { t } = useI18n();
  const toast = useToast();
  const target = marginTarget(state);
  const strategy = pricingStrategy(state);
  const step = roundingStep(state);
  // Example from the weakest costed product, so the strategy is easy to picture.
  const weakest = costAll(state)
    .filter((c) => c.hasRecipe && c.complete && c.marginPct !== null)
    .sort((a, b) => (a.marginPct as number) - (b.marginPct as number))[0];
  let example: string | null = null;
  if (weakest) {
    const below = (weakest.marginPct as number) < target;
    const p = priceForTargetMargin(weakest.costPerItem, pricingTarget(state, target), step);
    const sp = below && p !== null ? Math.max(weakest.sellingPrice, p) : weakest.sellingPrice;
    const m = sp > 0 ? ((sp - weakest.costPerItem) / sp) * 100 : null;
    example = below
      ? t("set.exText", { name: weakest.name, cost: rm(weakest.costPerItem), price: rm(sp), margin: pct(m) })
      : t("set.exMeets", { name: weakest.name, price: rm(weakest.sellingPrice), margin: pct(weakest.marginPct) });
  }
  return (
    <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("set.tabProfit")}>
      <SecHead title={t("set.tabProfit")} sub={t("set.profitHelp")} />
      <div className="grid grid-cols-2 gap-x-[18px] gap-y-4 max-[760px]:grid-cols-1">
        <TargetSetting
          value={target}
          onChange={(p) => {
            update((s) => ({ ...s, targetMarginPct: p }));
            toast(t("set.nTarget", { target: p }));
          }}
        />
        <WarnSetting
          value={warnPoints(state)}
          onSave={(n) => {
            update((s) => ({ ...s, warnPoints: n }));
            toast(t("set.nWarn", { n }));
          }}
        />
        <label className="field-label col-span-full text-[13.5px]">
          {t("set.strategy")}
          <select
            className="field"
            value={strategy}
            onChange={(e) => {
              const v = e.target.value as PricingStrategy;
              update((s) => ({ ...s, pricingStrategy: v, roundingStep: v === "round" ? 0.5 : 0.1 }));
              toast(t("set.nStrategy"));
            }}
          >
            {STRATEGIES.map((k) => (
              <option key={k} value={k}>
                {t(`set.ps.${k}` as "set.ps.target")}
              </option>
            ))}
          </select>
          <span className="font-normal">{t(`set.ps.${strategy}.d` as "set.ps.target.d")}</span>
        </label>
      </div>
      {example && (
        <p className="mt-3.5 rounded-lg bg-cream px-3.5 py-3 text-sm">
          <b>{t("set.exTitle")}</b>
          <br />
          {example}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------- Notifications
function NotifTab({ state, update }: { state: CostingState; update: Update }) {
  const { t } = useI18n();
  const toast = useToast();
  return (
    <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("set.tabNotif")}>
      <SecHead title={t("set.tabNotif")} sub={t("set.notifSub")} />
      <ul>
        {NOTIFY_KEYS.map((k) => {
          const on = notifyOn(state, k);
          return (
            <li key={k} className="flex items-center justify-between gap-4 border-b border-line py-3.5 first:pt-0 last:border-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <b id={`nl-${k}`} className="block font-semibold">{t(`nf.${k}` as "nf.lowMargin")}</b>
                <span className="mt-0.5 block text-[13.5px] text-muted">{t(`nf.${k}.d` as "nf.lowMargin.d")}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-labelledby={`nl-${k}`}
                onClick={() => {
                  update((s) => ({ ...s, notify: { ...s.notify, [k]: !on } as NotifyPrefs }));
                  toast(t("set.nNotif"));
                }}
                className={`relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors max-[760px]:h-10 max-[760px]:w-[60px] ${on ? "bg-gain" : "bg-line-strong"}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white transition-transform max-[760px]:left-1 max-[760px]:top-1 max-[760px]:h-8 max-[760px]:w-8 ${
                    on ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------ Privacy & security
function SecurityTab({ state, update, onSettingsReset }: { state: CostingState; update: Update; onSettingsReset: () => void }) {
  const { t, lang, setLang } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const { resetAll, loadSample } = useDataActions(ask);
  const savedEmail = useSyncExternalStore(subscribeEmail, getEmailSnapshot, getEmailServerSnapshot);
  const sessionAt = useSyncExternalStore(
    () => () => {},
    getSessionAt,
    () => null,
  );
  const hasData = state.products.length > 0 || state.ingredients.length > 0;
  // The password form: values are read from the fields only to be checked and
  // sent to Supabase Auth; never put in state, stored or logged.
  const cur = useRef<HTMLInputElement>(null);
  const nw = useRef<HTMLInputElement>(null);
  const conf = useRef<HTMLInputElement>(null);
  const [pwErrs, setPwErrs] = useState<MessageKey[]>([]);
  const [pwOk, setPwOk] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const idc = useId();
  const idn = useId();
  const idf = useId();

  async function changePassword() {
    if (pwBusy) return;
    const c = cur.current?.value ?? "";
    const n = nw.current?.value ?? "";
    const f = conf.current?.value ?? "";
    const e: MessageKey[] = [];
    if (!c) e.push("set.ePwCur");
    if (n.length < MIN_PASSWORD) e.push("set.ePwNew");
    else if (n === c) e.push("set.ePwSame");
    if (n !== f) e.push("set.ePwMatch");
    setPwErrs(e);
    setPwOk(false);
    if (e.length) return;
    setPwBusy(true);
    try {
      const sb = supabaseBrowser();
      const { data } = await sb.auth.getUser();
      const email = data.user?.email;
      if (!email) {
        setPwErrs(["auth.errOther"]);
        return;
      }
      // Re-check the current password before changing it.
      const check = await sb.auth.signInWithPassword({ email, password: c });
      if (check.error) {
        const kind = authErrorKind(check.error);
        setPwErrs([kind === "wrong" ? "set.ePwWrong" : AUTH_ERR[kind]]);
        return;
      }
      const { error } = await sb.auth.updateUser({ password: n });
      if (error) {
        setPwErrs([error.code === "same_password" ? "set.ePwSame" : AUTH_ERR[authErrorKind(error)]]);
        return;
      }
      for (const r of [cur, nw, conf]) if (r.current) r.current.value = "";
      setPwOk(true);
    } catch (err) {
      setPwErrs([AUTH_ERR[authErrorKind(err as Error)]]);
    } finally {
      setPwBusy(false);
    }
  }

  async function resetSettings() {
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
      pricingStrategy: undefined,
      phone: undefined,
      bizHours: undefined,
      profile: undefined,
      notify: undefined,
    }));
    setLang("en");
    onSettingsReset();
    toast(translate("en", "set.nSettingsReset"));
  }

  const when = sessionAt ? new Date(sessionAt).toLocaleTimeString(dateLocale(lang), { hour: "2-digit", minute: "2-digit" }) : "—";
  const row = (title: string, sub: string, button: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3.5 border-b border-line py-3.5 first:pt-0 last:border-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <b className="block font-semibold">{title}</b>
        <span className="mt-0.5 block text-[13.5px] text-muted">{sub}</span>
      </div>
      {button}
    </div>
  );
  return (
    <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("set.tabSecurity")}>
      <SecHead title={t("set.tabSecurity")} sub={t("set.secSub")} />
      <h3 className="mb-3 text-base font-semibold">{t("set.accInfo")}</h3>
      <dl className="grid grid-cols-[170px_minmax(0,1fr)] gap-x-3.5 gap-y-2 max-[760px]:grid-cols-1 max-[760px]:gap-y-0.5">
        {(
          [
            [t("set.fName"), state.profile?.name || "—"],
            [t("set.fEmail"), state.profile?.email || savedEmail || "—"],
            [t("set.shopName"), state.shopName || "—"],
            [t("set.accSession"), when],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-[13.5px] text-muted">{k}</dt>
            <dd className="mb-2 font-medium [overflow-wrap:anywhere] min-[761px]:mb-0">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-[22px] border-t border-line pt-[22px]">
        <h3 className="text-base font-semibold">{t("set.pwTitle")}</h3>
        <form
          noValidate
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            void changePassword();
          }}
          className="mt-3.5 flex max-w-[380px] flex-col gap-3"
        >
          {(
            [
              [idc, cur, "set.pwCur"],
              [idn, nw, "set.pwNew"],
              [idf, conf, "set.pwConf"],
            ] as const
          ).map(([id, ref, label]) => (
            <label key={id} htmlFor={id} className="field-label text-[13.5px]">
              {t(label)}
              {/* No name and no state: the value is never part of a form submission. */}
              <input id={id} ref={ref} type="password" className="field" autoComplete="off" />
            </label>
          ))}
          <div>
            <button type="submit" className="btn btn-primary" disabled={pwBusy} aria-busy={pwBusy}>
              {pwBusy ? t("auth.busy") : t("set.pwBtn")}
            </button>
          </div>
        </form>
        <ErrList keys={pwErrs} />
        {pwOk && (
          <p role="status" className="notice notice-info mt-3">
            {t("set.pwOk")}
          </p>
        )}
      </div>

      <div className="mt-[22px] border-t border-line pt-[22px]">
        <h3 className="mb-1 text-base font-semibold">{t("set.data")}</h3>
        <p className="mb-3 max-w-2xl text-[13.5px] text-muted">{t("set.dataWhere")}</p>
        <div className="flex flex-wrap gap-2.5">
          {state.businessType === "franchise" ? (
            <button type="button" className="btn" onClick={() => loadSample("franchise")}>
              {t("set.loadFranchise")}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => loadSample("restaurant")}>
              {t("set.loadRestaurant")}
            </button>
          )}
          {hasData && (
            <button type="button" className="btn btn-danger" onClick={() => resetAll()}>
              {t("set.reset")}
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">{t("set.keeps")}</p>
        <div className="mt-4">
          {row(
            t("set.resetSettings"),
            t("set.resetSettingsHelp"),
            <button type="button" className="btn" onClick={resetSettings}>
              {t("set.resetSettings")}
            </button>,
          )}
          {row(
            t("user.signOut"),
            t("set.signOutDesc"),
            <button
              type="button"
              className="btn"
              onClick={async () => {
                await signOutAll();
                router.replace("/login");
              }}
            >
              {t("user.signOut")}
            </button>,
          )}
        </div>
      </div>
      {dialog}
    </section>
  );
}

// ------------------------------------------------------------------- Page
function Loaded({ state, onSettingsReset }: { state: CostingState; onSettingsReset: () => void }) {
  const { t } = useI18n();
  const { update } = useCostingState();
  const [tab, setTab] = useState<TabId>("profile");
  return (
    <div className="grid grid-cols-[232px_minmax(0,1fr)] items-start gap-5 max-[900px]:grid-cols-1">
      <nav
        aria-label={t("nav.settings")}
        className="sticky top-[18px] flex flex-col gap-1 max-[900px]:static max-[900px]:grid max-[900px]:grid-cols-3 max-[900px]:gap-1.5 print:hidden"
      >
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-current={tab === x.id ? "true" : undefined}
            onClick={() => setTab(x.id)}
            className={`flex min-h-[42px] w-full items-center gap-[11px] rounded-lg px-3 py-2.5 text-left font-semibold max-[900px]:min-h-[60px] max-[900px]:flex-col max-[900px]:justify-center max-[900px]:gap-1 max-[900px]:border max-[900px]:px-1 max-[900px]:text-center max-[900px]:text-[13px] ${
              tab === x.id
                ? "bg-crust-soft text-accent max-[900px]:border-crust"
                : "text-muted hover:bg-hover hover:text-ink max-[900px]:border-line"
            }`}
          >
            <SvgIcon>{x.icon}</SvgIcon>
            <span>{t(x.label)}</span>
          </button>
        ))}
      </nav>
      <div className="min-w-0">
        {tab === "profile" && <ProfileTab state={state} update={update} />}
        {tab === "business" && <BusinessTab state={state} update={update} />}
        {tab === "language" && <LanguageTab />}
        {tab === "profit" && <ProfitTab state={state} update={update} />}
        {tab === "notif" && <NotifTab state={state} update={update} />}
        {tab === "security" && <SecurityTab state={state} update={update} onSettingsReset={onSettingsReset} />}
      </div>
    </div>
  );
}

export default function SettingsClient() {
  const { t } = useI18n();
  const { state } = useCostingState();
  // Bumped after a settings reset so every field shows its default again.
  const [resetKey, setResetKey] = useState(0);
  return (
    <div>
      <div className="mb-[18px]">
        <h1 className="page-title">{t("nav.settings")}</h1>
        <p className="mt-1.5 text-[15.5px] text-muted">{t("set.sub")}</p>
      </div>
      {state ? (
        <Loaded key={resetKey} state={state} onSettingsReset={() => setResetKey((k) => k + 1)} />
      ) : (
        <p className="text-sm text-muted">{t("common.loading")}</p>
      )}
    </div>
  );
}
