"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { MIN_PASSWORD, SCALE_PATH, endDemoSession, looksLikeEmail, rememberSignup, startPrototypeSignup } from "@/lib/auth/demo";
import { AUTH_ERR, authErrorKind, type AuthErrorKind } from "@/lib/costing/cloud";
import { supabaseBrowser, supabaseConfigured } from "@/lib/supabase/client";
import { useCostingState } from "@/lib/costing/store";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/dictionary";
import Preferences from "../ui/Preferences";
import Logo, { Wordmark } from "../ui/Logo";

type FieldId = "name" | "restaurant" | "email" | "password" | "confirm";
type Errors = Partial<Record<FieldId, { key: MessageKey; vars?: Record<string, number> }>>;
const ORDER: FieldId[] = ["name", "restaurant", "email", "password", "confirm"];
/** Shortest full name and restaurant name accepted (after trimming). */
const MIN_NAME = 2;

/**
 * Prototype demo sign-up. No account is created and nothing is sent anywhere.
 * Name, restaurant name and email are kept in this browser only. The two
 * password inputs are uncontrolled and have no name: their values are read
 * only to check length and that they match, then cleared. They are never put
 * in state, stored, logged or sent.
 */
export default function SignupClient() {
  const { t } = useI18n();
  const router = useRouter();
  const { update } = useCostingState();
  const [fullName, setFullName] = useState("");
  const [restaurant, setRestaurant] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [tried, setTried] = useState(false);
  const [authErr, setAuthErr] = useState<AuthErrorKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const refs: Record<FieldId, RefObject<HTMLInputElement | null>> = {
    name: useRef<HTMLInputElement>(null),
    restaurant: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: passRef,
    confirm: confirmRef,
  };

  /** Errors for the text fields (passwords are checked only on submit). */
  function textErrors(v: { fullName: string; restaurant: string; email: string }): Errors {
    const e: Errors = {};
    if (!v.fullName.trim()) e.name = { key: "su.errName" };
    else if (v.fullName.trim().length < MIN_NAME) e.name = { key: "su.errNameShort", vars: { n: MIN_NAME } };
    if (!v.restaurant.trim()) e.restaurant = { key: "su.errRestaurant" };
    else if (v.restaurant.trim().length < MIN_NAME) e.restaurant = { key: "su.errRestaurantShort", vars: { n: MIN_NAME } };
    if (!v.email.trim()) e.email = { key: "su.errEmailEmpty" };
    else if (!looksLikeEmail(v.email)) e.email = { key: "su.errEmail" };
    return e;
  }

  /** After a failed attempt, text-field messages update as the user types;
   *  password messages stay until those fields are edited. */
  function onText(field: "name" | "restaurant" | "email", value: string) {
    const next = { fullName, restaurant, email, [field === "name" ? "fullName" : field]: value };
    if (field === "name") setFullName(value);
    if (field === "restaurant") setRestaurant(value);
    if (field === "email") setEmail(value);
    if (tried) {
      const te = textErrors(next);
      setErrors((prev) => ({ ...prev, name: te.name, restaurant: te.restaurant, email: te.email }));
    }
  }

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (busy) return;
    setTried(true);
    setAuthErr(null);
    const e = textErrors({ fullName, restaurant, email });
    // Read once, compare, never keep.
    const pass = passRef.current?.value ?? "";
    const confirm = confirmRef.current?.value ?? "";
    if (pass === "") e.password = { key: "su.errPassword" };
    else if (pass.length < MIN_PASSWORD) e.password = { key: "su.errPasswordShort", vars: { n: MIN_PASSWORD } };
    if (confirm === "") e.confirm = { key: "su.errConfirm" };
    else if (pass !== "" && confirm !== pass) e.confirm = { key: "su.errMismatch" };
    setErrors(e);

    const firstBad = ORDER.find((f) => e[f]);
    if (firstBad) {
      refs[firstBad].current?.focus();
      return;
    }

    if (supabaseConfigured) {
      // Real account: the password goes only to Supabase Auth.
      setBusy(true);
      try {
        const { data, error } = await supabaseBrowser().auth.signUp({
          email: email.trim(),
          password: pass,
          options: {
            data: { full_name: fullName.trim(), shop_name: restaurant.trim() },
            emailRedirectTo: `${window.location.origin}/login`,
          },
        });
        if (error) {
          setAuthErr(authErrorKind(error));
          return;
        }
        if (passRef.current) passRef.current.value = "";
        if (confirmRef.current) confirmRef.current.value = "";
        rememberSignup({ fullName, restaurantName: restaurant, email });
        // Email confirmation on: sign in after confirming (the business type step follows).
        if (!data.session) {
          setSentTo(email.trim());
          return;
        }
        endDemoSession();
        router.replace(SCALE_PATH);
      } catch (err) {
        setAuthErr(authErrorKind(err as Error));
      } finally {
        setBusy(false);
      }
      return;
    }

    // Valid: clear the password inputs before doing anything else.
    if (passRef.current) passRef.current.value = "";
    if (confirmRef.current) confirmRef.current.value = "";

    // Shown in the sidebar (shop chip) and Settings. Only these fields
    // change; products, ingredients and other settings are kept.
    update((s) => ({
      ...s,
      shopName: restaurant.trim(),
      profile: { name: fullName.trim(), email: email.trim(), title: s.profile?.title ?? "", phone: s.profile?.phone ?? "" },
    }));
    startPrototypeSignup({ fullName, restaurantName: restaurant, email });
    router.replace(SCALE_PATH);
  }

  const errCount = ORDER.filter((f) => errors[f]).length;
  const msg = (f: FieldId) => (errors[f] ? t(errors[f].key, errors[f].vars) : undefined);

  return (
    <div className="card w-full max-w-[460px] p-6 sm:p-8">
      <div className="mb-3.5 flex justify-end">
        <Preferences />
      </div>
      <Link href="/welcome" aria-label={t("app.name")} className="flex items-center gap-[11px] rounded-md">
        <Logo size={52} />
        <Wordmark by={t("brand.by")} size={26} />
      </Link>
      <p className="mb-5 mt-1.5 text-sm text-muted">{t("app.tagline")}</p>

      <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("su.step")}</p>
      <h1 className="mt-1 font-display text-[1.625rem] font-bold leading-tight tracking-tight">{t("su.title")}</h1>
      <p className="mt-1.5 text-muted">{t("su.subtitle")}</p>

      <p className="notice notice-info mt-4 text-[13px]" role="note">
        <span className="font-semibold">{t("su.prototype")}</span> {t("su.prototypeDetail")}
      </p>

      {tried && errCount > 0 && (
        <p role="alert" className="mt-4 text-sm font-medium text-loss">
          {t("su.errSummary")}
        </p>
      )}

      <form onSubmit={onSubmit} noValidate autoComplete="off" className="mt-[18px] flex flex-col gap-3.5">
        <Field label={t("su.fullName")} error={msg("name")}>
          {(id, describedBy) => (
            <input
              id={id}
              ref={refs.name}
              className="field"
              autoComplete="name"
              maxLength={80}
              value={fullName}
              placeholder={t("su.fullNamePh")}
              aria-invalid={!!errors.name}
              aria-describedby={describedBy}
              onChange={(e) => onText("name", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("su.restaurant")} error={msg("restaurant")}>
          {(id, describedBy) => (
            <input
              id={id}
              ref={refs.restaurant}
              className="field"
              autoComplete="organization"
              maxLength={80}
              value={restaurant}
              placeholder={t("su.restaurantPh")}
              aria-invalid={!!errors.restaurant}
              aria-describedby={describedBy}
              onChange={(e) => onText("restaurant", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("su.email")} error={msg("email")}>
          {(id, describedBy) => (
            <input
              id={id}
              ref={refs.email}
              className="field"
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={254}
              value={email}
              placeholder={t("login.emailPlaceholder")}
              aria-invalid={!!errors.email}
              aria-describedby={describedBy}
              onChange={(e) => onText("email", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("su.password")} hint={t("su.passwordHint", { n: MIN_PASSWORD })} error={msg("password")}>
          {(id, describedBy) => (
            // Uncontrolled and without a name, so it is never part of a form submission.
            <input
              id={id}
              ref={passRef}
              className="field"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              aria-describedby={describedBy}
              onChange={() => setErrors((prev) => ({ ...prev, password: undefined, confirm: undefined }))}
            />
          )}
        </Field>
        <Field label={t("su.confirm")} error={msg("confirm")}>
          {(id, describedBy) => (
            <input
              id={id}
              ref={confirmRef}
              className="field"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.confirm}
              aria-describedby={describedBy}
              onChange={() => setErrors((prev) => ({ ...prev, confirm: undefined }))}
            />
          )}
        </Field>
        {authErr && (
          <p role="alert" className="text-sm text-loss">
            {t(AUTH_ERR[authErr])}
          </p>
        )}
        {sentTo && (
          <p role="status" className="notice notice-info !mb-0 text-sm">
            {t("auth.checkEmail", { email: sentTo })}
          </p>
        )}
        <button type="submit" className="btn btn-primary mt-1 w-full" disabled={busy} aria-busy={busy}>
          {busy ? t("auth.busy") : t("su.create")}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        {t("su.haveAccount")}{" "}
        <Link href="/login" className="text-action text-sm">
          {t("su.signIn")}
        </Link>
      </p>
    </div>
  );
}

/** Label, input, optional hint and error message, linked for screen readers. */
function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = error ? errId : hint ? hintId : undefined;
  return (
    <label className="field-label text-[13.5px]" htmlFor={id}>
      {label}
      {children(id, describedBy)}
      {hint && !error && (
        <span id={hintId} className="text-xs font-normal text-muted">
          {hint}
        </span>
      )}
      {error && (
        <span id={errId} className="text-loss">
          {error}
        </span>
      )}
    </label>
  );
}
