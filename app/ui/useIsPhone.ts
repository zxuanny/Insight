"use client";

import { useSyncExternalStore } from "react";

/** The app's phone breakpoint (the sidebar turns into a drawer here too). */
const QUERY = "(max-width: 760px)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** True on phone-width screens. For layouts that differ in content, not only
 *  in style. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false, // server: assume the wide layout
  );
}
