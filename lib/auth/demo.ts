/**
 * Demo sign-in. There is no real account system: the "session" is a flag
 * cookie, and the email is kept only to show it in the top bar. The password
 * is never read into state, stored, logged or sent anywhere.
 */
export const SESSION_COOKIE = "lakulaba_session";
export const SESSION_VALUE = "demo";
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
  if (!raw || !/^\/[A-Za-z0-9\-_/]*(\?[A-Za-z0-9\-_=&.%]*)?$/.test(raw) || raw.startsWith("//") || raw.startsWith("/login")) return "/";
  return raw;
}

export function startDemoSession(email: string) {
  document.cookie = `${SESSION_COOKIE}=${SESSION_VALUE}; path=/; max-age=${THIRTY_DAYS}; SameSite=Lax`;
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
