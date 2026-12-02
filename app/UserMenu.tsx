"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { endDemoSession, getEmailServerSnapshot, getEmailSnapshot, subscribeEmail } from "@/lib/auth/demo";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Demo user's email and a "Sign out" action in the top bar. */
export default function UserMenu() {
  const { t } = useI18n();
  const router = useRouter();
  const email = useSyncExternalStore(subscribeEmail, getEmailSnapshot, getEmailServerSnapshot);

  function signOut() {
    endDemoSession();
    router.replace("/login");
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      {email && (
        <span className="max-w-[12rem] truncate text-muted" title={t("user.signedInAs", { email })}>
          {email}
        </span>
      )}
      <button type="button" onClick={signOut} className="text-action">
        {t("user.signOut")}
      </button>
    </div>
  );
}
