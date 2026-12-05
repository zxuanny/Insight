"use client";

import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { DEFAULT_LANG, isLang, translate, type Lang, type MessageKey, type Vars } from "./dictionary";

const STORAGE_KEY = "lakulaba.lang";

const listeners = new Set<() => void>();

function readLang(): Lang {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (isLang(v)) return v;
    if (typeof navigator !== "undefined" && navigator.language.startsWith("ms")) return "ms";
    return DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

// Server and the first client render use the default; the saved choice is
// applied right after hydration, so the markup always matches.
const getServerSnapshot = (): Lang => DEFAULT_LANG;

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

let memoryLang: Lang | null = null;

function getSnapshot(): Lang {
  return memoryLang ?? readLang();
}

function writeLang(next: Lang) {
  memoryLang = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l());
}

export type Translate = (key: MessageKey, vars?: Vars) => string;

/** Like t(), but `{name}` placeholders listed in `nodes` become React nodes
 *  (e.g. a highlighted number inside a sentence). */
export type Rich = (key: MessageKey, nodes: Record<string, ReactNode>, vars?: Vars) => ReactNode;

type I18n = { lang: Lang; setLang: (l: Lang) => void; t: Translate; rich: Rich };

function makeRich(lang: Lang): Rich {
  return (key, nodes, vars) => {
    const parts = translate(lang, key, vars).split(/\{(\w+)\}/);
    return parts.map((part, i) =>
      i % 2 === 1 && part in nodes ? <Fragment key={i}>{nodes[part]}</Fragment> : part,
    );
  };
}

const Ctx = createContext<I18n>({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (key, vars) => translate(DEFAULT_LANG, key, vars),
  rich: makeRich(DEFAULT_LANG),
});

/** One language for the whole app, saved in localStorage. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const t = useCallback<Translate>((key, vars) => translate(lang, key, vars), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang === "ms" ? "ms" : "en";
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang: writeLang, t, rich: makeRich(lang) }), [lang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
