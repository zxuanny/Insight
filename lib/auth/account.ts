/**
 * Small helpers around Supabase accounts: form checks, the post-sign-in
 * redirect, and the signed-in email shown in the top bar. Passwords are only
 * ever sent to Supabase Auth, never stored here.
 */

/** Where new accounts choose their business type and how to start. */
export const SCALE_PATH = "/signup/business-type";
const SIGNUP_KEY = "lakulaba.signup.v1";
const EMAIL_KEY = "lakulaba.email";
const SESSION_AT_KEY = "lakulaba.sessionAt";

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

/** Minimum password length (sign-up and password change). */
export const MIN_PASSWORD = 8;

/** Names typed on the sign-up form, for the business type step's greeting. */
type SignupInfo = { fullName: string; restaurantName: string; email: string; createdAt: string };

export function rememberSignup(info: { fullName: string; restaurantName: string; email: string }) {
  const record: SignupInfo = {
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

let signupRaw: string | null = null;
let signupVal: SignupInfo | null = null;

/** The saved sign-up names, or null. Returns the same object while the
 *  stored value is unchanged (safe for useSyncExternalStore). */
export function getSignup(): SignupInfo | null {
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
    const x = raw ? (JSON.parse(raw) as Partial<SignupInfo>) : null;
    if (x && typeof x.fullName === "string" && typeof x.restaurantName === "string" && typeof x.email === "string") {
      signupVal = x as SignupInfo;
    }
  } catch {
    // Corrupt value: treated as no sign-up.
  }
  return signupVal;
}

export const getSignupServer = (): SignupInfo | null => null;

/** The signed-in email shown in the top bar and Settings. */
export function rememberEmail(email: string) {
  try {
    window.localStorage.setItem(EMAIL_KEY, email.trim());
    window.localStorage.setItem(SESSION_AT_KEY, new Date().toISOString());
  } catch {
    // Storage blocked: the email just isn't shown.
  }
  notify();
}

export function forgetEmail() {
  try {
    window.localStorage.removeItem(EMAIL_KEY);
    window.localStorage.removeItem(SESSION_AT_KEY);
    window.localStorage.removeItem(SIGNUP_KEY);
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

/** When this sign-in started (ISO), or null. */
export function getSessionAt(): string | null {
  try {
    return window.localStorage.getItem(SESSION_AT_KEY);
  } catch {
    return null;
  }
}
