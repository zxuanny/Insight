"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Light or dark, saved in localStorage and applied as <html data-theme>.
 *  An inline script in the layout sets it before the first paint, so there is
 *  no flash. Printing always uses the light theme (see globals.css). */
export type Theme = "light" | "dark";

export const THEME_KEY = "lakulaba.theme";

/** Runs in <head> before the page paints. */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}`;

const listeners = new Set<() => void>();

function readTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) {
      apply(e.newValue === "dark" ? "dark" : "light");
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

function apply(t: Theme) {
  if (t === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
  listeners.forEach((l) => l());
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, (): Theme => "light");
  const setTheme = useCallback((t: Theme) => {
    try {
      window.localStorage.setItem(THEME_KEY, t);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
    apply(t);
  }, []);
  return { theme, setTheme };
}
