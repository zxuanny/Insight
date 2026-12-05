/**
 * Demo sign-in. There is no real account system: the "session" is a flag
 * cookie, and the email is kept only to show it in the top bar. The password
 * is never read into state, stored, logged or sent anywhere.
 */
export const SESSION_COOKIE = "lakulaba_session";
export const SESSION_VALUE = "demo";
/** Set by the prototype sign-up until a business scale is chosen. While it is
 *  set, proxy.ts sends every app page to the business scale step, so the step
 *  can't be skipped by typing the Dashboard URL. */
export const ONBOARDING_COOKIE = "lakulaba_onboarding";
export const ONBOARDING_PENDING = "scale";
/** Where the business scale step lives. */
export const SCALE_PATH = "/signup/business-type";
/** Prototype sign-up details (no password, ever). */
const SIGNUP_KEY = "lakulaba.signup.v1";
const EMAIL_KEY = "lakulaba.demoEmail";
const SESSION_AT_KEY = "lakulaba.sessionAt";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

/** A plausible address: something@something.tld, no spaces. */
export function looksLikeEmail(s: string): boolean {
  const v = s.trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

/** Only same-site paths (with a plain query such as ?tab=ai) are allowed as a
 *  redirect target after sign-in; anything else goes to the dashboard. */
export function safeNext(raw: string | null): string {
  if (
    !raw ||
    !/^\/[A-Za-z0-9\-_/]*(\?[A-Za-z0-9\-_=&.%+*]*)?$/.test(raw) ||
    raw.startsWith("//") ||
    raw.startsWith("/login") ||
    raw.startsWith("/signup")
  )
    return "/";
  return raw;
}

/** Minimum password length on the prototype sign-up form. */
export const MIN_PASSWORD = 8;

/** What the prototype sign-up keeps in this browser. There is deliberately
 *  no password field: passwords are never stored or sent. */
export type PrototypeSignup = { fullName: string; restaurantName: string; email: string; createdAt: string };

/** Prototype sign-up: starts the demo session, saves the details above and
 *  marks the business scale step as pending. No account is created anywhere. */
export function startPrototypeSignup(info: { fullName: string; restaurantName: string; email: string }) {
  rememberSignup(info);
  document.cookie = `${ONBOARDING_COOKIE}=${ONBOARDING_PENDING}; path=/; max-age=${THIRTY_DAYS}; SameSite=Lax`;
  startDemoSession(info.email);
}

/** Keeps the sign-up names for the business type step's greeting. */
export function rememberSignup(info: { fullName: string; restaurantName: string; email: string }) {
  const record: PrototypeSignup = {
    fullName: info.fullName.trim(),
    restaurantName: info.restaurantName.trim(),
    email: info.email.trim(),
    createdAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(SIGNUP_KEY, JSON.stringify(record));
  } catch {
    // Storage blocked: the flow still works for this visit.
  }
}

/** The business scale has been chosen: app pages open normally again. */
export function finishOnboarding() {
  document.cookie = `${ONBOARDING_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

let signupRaw: string | null = null;
let signupVal: PrototypeSignup | null = null;

/** The saved prototype sign-up details, or null. Returns the same object
 *  while the stored value is unchanged (safe for useSyncExternalStore). */
export function getPrototypeSignup(): PrototypeSignup | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(SIGNUP_KEY);
  } catch {
    return null;
  }
  if (raw === signupRaw) return signupVal;
  signupRaw = raw;
  signupVal = null;
  try {
    const x = raw ? (JSON.parse(raw) as Partial<PrototypeSignup>) : null;
    if (x && typeof x.fullName === "string" && typeof x.restaurantName === "string" && typeof x.email === "string") {
      signupVal = x as PrototypeSignup;
    }
  } catch {
    // Corrupt value: treated as no sign-up.
  }
  return signupVal;
}

export const getPrototypeSignupServer = (): PrototypeSignup | null => null;

export function startDemoSession(email: string) {
  document.cookie = `${SESSION_COOKIE}=${SESSION_VALUE}; path=/; max-age=${THIRTY_DAYS}; SameSite=Lax`;
  rememberEmail(email);
}

/** The signed-in email shown in the top bar and Settings (demo or account). */
export function rememberEmail(email: string) {
  try {
    window.localStorage.setItem(EMAIL_KEY, email.trim());
    window.localStorage.setItem(SESSION_AT_KEY, new Date().toISOString());
  } catch {
    // Storage blocked: the session works, the email just isn't shown.
  }
  notify();
}

export function endDemoSession() {
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  finishOnboarding();
  try {
    window.localStorage.removeItem(EMAIL_KEY);
    window.localStorage.removeItem(SESSION_AT_KEY);
  } catch {
    // Nothing to clear.
  }
  notify();
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function subscribeEmail(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function getEmailSnapshot(): string | null {
  try {
    return window.localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

export const getEmailServerSnapshot = (): string | null => null;

/** When this demo session started (ISO), or null. */
export function getSessionAt(): string | null {
  try {
    return window.localStorage.getItem(SESSION_AT_KEY);
  } catch {
    return null;
  }
}
