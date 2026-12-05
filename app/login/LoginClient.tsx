"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { looksLikeEmail, safeNext, startDemoSession } from "@/lib/auth/demo";
import { useI18n } from "@/lib/i18n/I18nProvider";
import Preferences from "../ui/Preferences";
import Logo, { Wordmark } from "../ui/Logo";
import { useStartDemo } from "../ui/useStartDemo";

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
  const startDemo = useStartDemo();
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
    <div className="card w-full max-w-[420px] p-6 sm:p-8">
      <div className="mb-3.5 flex justify-end">
        <Preferences />
      </div>
      <Link href="/welcome" aria-label={t("app.name")} className="flex items-center gap-[11px] rounded-md">
        <Logo size={52} />
        <Wordmark by={t("brand.by")} size={26} />
      </Link>
      <p className="mb-5 mt-1.5 text-sm text-muted">{t("app.tagline")}</p>

      <h1 className="font-display text-[1.625rem] font-bold leading-tight tracking-tight">{t("login.title")}</h1>
      <p className="mt-1.5 text-muted">{t("login.subtitle")}</p>

      <form onSubmit={onSubmit} noValidate autoComplete="off" className="mt-[18px] flex flex-col gap-3.5">
        <label className="field-label text-[13.5px]" htmlFor={emailId}>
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
        <label className="field-label text-[13.5px]" htmlFor={passId}>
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

      <button type="button" onClick={() => { startDemo(); router.replace(safeNext(new URLSearchParams(window.location.search).get("next"))); }} className="btn mt-2.5 w-full">
        {t("login.demo")}
      </button>

      <p className="mt-4 text-center text-sm text-muted">
        {t("login.noAccount")}{" "}
        <Link href="/signup" className="text-action text-sm">
          {t("login.signUpLink")}
        </Link>
      </p>

      <p className="mt-4 text-[12.5px] text-muted">
        <span className="font-semibold text-ink">{t("login.note")}</span> {t("login.noteDetail")}
      </p>
    </div>
  );
}
