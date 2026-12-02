"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { looksLikeEmail, startDemoSession } from "@/lib/auth/demo";
import { useCostingState } from "@/lib/costing/store";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import Preferences from "../ui/Preferences";
import Logo, { Wordmark } from "../ui/Logo";

const MIN_PASSWORD = 8;
const nameOk = (s: string) => {
  const n = s.trim().length;
  return n >= 2 && n <= 80;
};

type Field = "name" | "business" | "email" | "password" | "confirm";

const ERR: Record<Field, MessageKey> = {
  name: "signup.errName",
  business: "signup.errBusiness",
  email: "signup.errEmail",
  password: "signup.errPassword",
  confirm: "signup.errConfirm",
};

/**
 * Demo sign-up (step 1 of 2), built like the sign-in page. Nothing is sent to
 * a server: the passwords are read from the inputs only to check length and
 * that they match, and are never put in state, stored, logged or sent. The
 * restaurant name becomes the shop name; then the user picks a business scale.
 */
export default function SignupClient() {
  const { t } = useI18n();
  const router = useRouter();
  const { update } = useCostingState();
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Field[]>([]);
  // Passwords are only ever read from these inputs, never copied into state.
  const passRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const ids = { name: `${id}-name`, business: `${id}-biz`, email: `${id}-email`, password: `${id}-pass`, confirm: `${id}-confirm` };
  const summaryId = `${id}-errors`;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pass = passRef.current?.value ?? "";
    const found: Field[] = [];
    if (!nameOk(name)) found.push("name");
    if (!nameOk(business)) found.push("business");
    if (!looksLikeEmail(email)) found.push("email");
    if (pass.length < MIN_PASSWORD) found.push("password");
    else if (pass !== (confirmRef.current?.value ?? "")) found.push("confirm");
    setErrors(found);
    if (found.length > 0) {
      // Move focus to the first field with a problem; the summary is announced.
      document.getElementById(ids[found[0]])?.focus();
      return;
    }
    startDemoSession(email);
    update((s) => ({ ...s, shopName: business.trim() }));
    router.replace("/onboarding");
  }

  const bad = (f: Field) => errors.includes(f);
  const fieldProps = (f: Field) => ({
    id: ids[f],
    className: "field",
    "aria-invalid": bad(f),
    "aria-describedby": bad(f) ? summaryId : undefined,
  });

  return (
    <div className="card w-full max-w-[420px] p-6 sm:p-8">
      <div className="mb-3.5 flex justify-end">
        <Preferences />
      </div>
      <Link href="/login" aria-label={t("app.name")} className="flex items-center gap-[11px] rounded-md">
        <Logo size={52} cup />
        <Wordmark by={t("brand.by")} size={26} />
      </Link>
      <p className="mb-5 mt-1.5 text-sm text-muted">{t("app.tagline")}</p>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="font-display text-[1.625rem] font-bold leading-tight tracking-tight">{t("signup.title")}</h1>
        <span className="rounded-md bg-butter-soft px-2 py-1 text-xs font-semibold text-amber-ink">{t("signup.badge")}</span>
      </div>
      <p className="mt-1.5 text-muted">{t("signup.subtitle")}</p>
      <p className="mt-3 text-[12.5px] font-bold text-amber-ink">{t("signup.step")}</p>

      <form onSubmit={onSubmit} noValidate autoComplete="off" className="mt-[18px] flex flex-col gap-3.5">
        {errors.length > 0 && (
          <div id={summaryId} role="alert" className="rounded-lg bg-loss-soft px-4 py-3 text-[13.5px] font-semibold text-loss">
            <ul className="list-disc space-y-0.5 pl-5">
              {errors.map((f) => (
                <li key={f}>{t(ERR[f], { n: MIN_PASSWORD })}</li>
              ))}
            </ul>
          </div>
        )}

        <label className="field-label text-[13.5px]" htmlFor={ids.name}>
          {t("signup.fullName")}
          <input {...fieldProps("name")} type="text" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field-label text-[13.5px]" htmlFor={ids.business}>
          {t("signup.business")}
          <input
            {...fieldProps("business")}
            type="text"
            autoComplete="off"
            maxLength={80}
            value={business}
            onChange={(e) => setBusiness(e.target.value)}
          />
        </label>
        <label className="field-label text-[13.5px]" htmlFor={ids.email}>
          {t("login.email")}
          <input
            {...fieldProps("email")}
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            placeholder={t("signup.emailPlaceholder")}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field-label text-[13.5px]" htmlFor={ids.password}>
          {t("signup.password", { n: MIN_PASSWORD })}
          {/* Uncontrolled and without a name, so it is never part of a form submission. */}
          <input {...fieldProps("password")} ref={passRef} type="password" autoComplete="off" />
        </label>
        <label className="field-label text-[13.5px]" htmlFor={ids.confirm}>
          {t("signup.confirm")}
          <input {...fieldProps("confirm")} ref={confirmRef} type="password" autoComplete="off" />
        </label>
        <button type="submit" className="btn btn-primary w-full">
          {t("signup.submit")}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        {t("signup.haveAccount")}{" "}
        <Link href="/login" className="font-semibold text-link hover:underline">
          {t("login.signIn")}
        </Link>
      </p>

      <p className="mt-4 text-[12.5px] text-muted">{t("signup.note")}</p>
    </div>
  );
}
