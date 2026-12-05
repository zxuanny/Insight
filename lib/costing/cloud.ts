"use client";

import { endDemoSession, rememberEmail } from "@/lib/auth/demo";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { supabaseBrowser, supabaseConfigured } from "@/lib/supabase/client";
import { freshStart } from "./businessType";
import { clearLocalState, replaceState, setRemoteSaver } from "./store";
import type { BusinessType, CostingState } from "./types";

/**
 * Real accounts (Supabase). The costing data is one JSON row per user in
 * costing_state; the business type lives in profiles and is fixed at sign-up.
 * localStorage stays as the cache / offline copy. The demo never comes here.
 */
export type Account = { userId: string; email: string; businessType: BusinessType | null };

/** undefined = not checked yet, null = no account (demo or signed out). */
let account: Account | null | undefined;
const listeners = new Set<() => void>();
function setAccount(a: Account | null) {
  account = a;
  listeners.forEach((l) => l());
}
export const subscribeAccount = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getAccount = () => account;
export const getAccountServer = (): Account | null | undefined => undefined;

export type AuthErrorKind = "wrong" | "unconfirmed" | "network" | "exists" | "weak" | "other";

export const AUTH_ERR: Record<AuthErrorKind, MessageKey> = {
  wrong: "auth.errWrong",
  unconfirmed: "auth.errUnconfirmed",
  network: "auth.errNetwork",
  exists: "auth.errExists",
  weak: "auth.errWeak",
  other: "auth.errOther",
};

export function authErrorKind(e: { code?: string; status?: number; name?: string; message?: string }): AuthErrorKind {
  if (e.code === "invalid_credentials") return "wrong";
  if (e.code === "email_not_confirmed") return "unconfirmed";
  if (e.code === "user_already_exists" || e.code === "email_exists") return "exists";
  if (e.code === "weak_password") return "weak";
  if (e.name === "AuthRetryableFetchError" || e.status === 0 || /fetch|network/i.test(e.message ?? "")) return "network";
  return "other";
}

const SAVE_DELAY_MS = 800;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending: CostingState | null = null;

async function flush() {
  clearTimeout(timer);
  const a = account;
  const data = pending;
  pending = null;
  if (!a || !data) return;
  const { error } = await supabaseBrowser()
    .from("costing_state")
    .upsert({ user_id: a.userId, data, updated_at: new Date().toISOString() });
  // Not saved (e.g. offline): keep it queued; the local copy is already safe.
  if (error && pending === null) pending = data;
}

let listening = false;
function startSaver() {
  if (!listening) {
    listening = true;
    window.addEventListener("pagehide", () => void flush());
    window.addEventListener("online", () => void flush());
  }
  setRemoteSaver((s) => {
    // The business type comes from the account, whatever the page tried to set.
    const bt = account?.businessType;
    if (bt && s.businessType !== bt) {
      s = { ...s, businessType: bt };
      replaceState(s);
    }
    pending = s;
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY_MS);
  });
}

/** On app start and after sign-in: if there is a Supabase session, load the
 *  account's data into the store and start saving changes to it. */
export async function loadAccount(): Promise<Account | null> {
  if (!supabaseConfigured) {
    setAccount(null);
    return null;
  }
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user) {
    setRemoteSaver(null);
    setAccount(null);
    return null;
  }
  const [profile, row] = await Promise.all([
    sb.from("profiles").select("business_type").eq("id", user.id).maybeSingle(),
    sb.from("costing_state").select("data").eq("user_id", user.id).maybeSingle(),
  ]);
  const businessType = (profile.data?.business_type as BusinessType | undefined) ?? null;
  const a: Account = { userId: user.id, email: user.email ?? "", businessType };
  if (row.data?.data) replaceState({ ...(row.data.data as CostingState), ...(businessType ? { businessType } : {}) });
  setAccount(a);
  rememberEmail(a.email);
  // Only sync once the saved copy was read, so an offline start can't overwrite it.
  if (!profile.error && !row.error) startSaver();
  return a;
}

/** Business type step for a real account: saves the profile and the fresh
 *  matching sample. "none" = no Supabase session (demo sign-up path). */
export async function finishAccountSetup(bt: BusinessType, localShopName?: string): Promise<"ok" | "error" | "none"> {
  if (!supabaseConfigured) return "none";
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user) return "none";
  const meta = user.user_metadata as { full_name?: string; shop_name?: string };
  const shopName = (meta.shop_name ?? localShopName ?? "").trim() || undefined;
  const fresh = freshStart(bt, {
    shopName,
    profile: { name: meta.full_name ?? "", email: user.email ?? "", title: "", phone: "" },
  });
  const p = await sb.from("profiles").upsert({ id: user.id, business_type: bt, shop_name: shopName ?? null });
  if (p.error) return "error";
  const c = await sb.from("costing_state").upsert({ user_id: user.id, data: fresh, updated_at: new Date().toISOString() });
  if (c.error) return "error";
  replaceState(fresh);
  setAccount({ userId: user.id, email: user.email ?? "", businessType: bt });
  rememberEmail(user.email ?? "");
  startSaver();
  return "ok";
}

/** Before the demo starts: cut the account off WITHOUT saving anything to it,
 *  end its session and drop its local copy, so demo data never reaches it. */
export async function detachAccount() {
  setRemoteSaver(null);
  clearTimeout(timer);
  pending = null;
  if (supabaseConfigured) {
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getSession();
    if (data.session) await sb.auth.signOut().catch(() => {});
  }
  clearLocalState();
  setAccount(null);
}

/** Sign out of the account (if any) and the demo. An account's local copy is
 *  removed so the next person on this browser doesn't see it. */
export async function signOutAll() {
  let hadAccount = !!account;
  if (supabaseConfigured) {
    await flush().catch(() => {});
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getSession();
    hadAccount ||= !!data.session;
    await sb.auth.signOut().catch(() => {});
  }
  setRemoteSaver(null);
  endDemoSession();
  if (hadAccount) clearLocalState();
  setAccount(null);
}
