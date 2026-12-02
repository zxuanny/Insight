"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { looksLikeEmail, safeNext, startDemoSession } from "@/lib/auth/demo";
import { useI18n } from "@/lib/i18n/I18nProvider";
import LanguageSwitch from "../ui/LanguageSwitch";
import Logo from "../ui/Logo";

/**
 * Demo sign-in. Any email that looks like an email and any non-empty
 * password is accepted. The password is read from the form only to check it
 * is not empty: it is never put in state, stored, logged or sent anywhere
 * (the form has no action and no request is made). Only the demo session
 * cookie and the email (for display) are saved.
 */
export default function LoginClient() {
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [passwordMissing, setPasswordMissing] = useState(false);
  // The password is only ever read from this input, never copied into state.
  const passRef = useRef<HTMLInputElement>(null);
  const emailId = useId();
  const passId = useId();
  const emailErr = `${emailId}-err`;
  const passErr = `${passId}-err`;

  const emailBad = !looksLikeEmail(email);

  function enter(addr: string) {
    startDemoSession(addr);
    router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTried(true);
    // Only "is it empty?" is checked; the value itself is never kept.
    const missing = (passRef.current?.value ?? "") === "";
    setPasswordMissing(missing);
    if (emailBad || missing) return;
    enter(email);
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-4 sm:py-10">
      <div className="flex justify-end">
        <LanguageSwitch />
      </div>
      <div className="card p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={52} />
          <div>
            <p className="text-2xl font-semibold tracking-tight">{t("app.name")}</p>
            <p className="mt-0.5 text-sm text-muted">{t("app.tagline")}</p>
          </div>
        </div>

        <h1 className="section-title mt-6 text-center">{t("login.title")}</h1>
        <p className="mt-1 text-center text-sm text-muted">{t("login.subtitle")}</p>

        <form onSubmit={onSubmit} noValidate autoComplete="off" className="mt-5 flex flex-col gap-4">
          <label className="field-label" htmlFor={emailId}>
            {t("login.email")}
            <input
              id={emailId}
              className="field"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              placeholder={t("login.emailPlaceholder")}
              aria-invalid={tried && emailBad}
              aria-describedby={tried && emailBad ? emailErr : undefined}
              onChange={(e) => setEmail(e.target.value)}
            />
            {tried && emailBad && (
              <span id={emailErr} role="alert" className="text-loss">
                {t("login.errEmail")}
              </span>
            )}
          </label>
          <label className="field-label" htmlFor={passId}>
            {t("login.password")}
            {/* Uncontrolled and without a name, so it is never part of a form submission. */}
            <input
              id={passId}
              ref={passRef}
              className="field"
              type="password"
              autoComplete="off"
              aria-invalid={tried && passwordMissing}
              aria-describedby={tried && passwordMissing ? passErr : undefined}
              onChange={() => setPasswordMissing(false)}
            />
            {tried && passwordMissing && (
              <span id={passErr} role="alert" className="text-loss">
                {t("login.errPassword")}
              </span>
            )}
          </label>
          <button type="submit" className="btn btn-primary w-full">
            {t("login.signIn")}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          {t("login.or")}
          <span className="h-px flex-1 bg-line" />
        </div>
        <button type="button" onClick={() => enter(t("login.demoEmail"))} className="btn w-full">
          {t("login.demo")}
        </button>

        <div className="mt-5 rounded-md border border-butter bg-butter-soft px-3 py-2.5 text-xs">
          <p className="font-medium">{t("login.note")}</p>
          <p className="mt-1 text-muted">{t("login.noteDetail")}</p>
        </div>
      </div>
    </div>
  );
}
