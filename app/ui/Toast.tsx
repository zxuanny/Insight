"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";

type Kind = "ok" | "err";
type Item = { id: number; msg: string; kind: Kind };
type ToastFn = (msg: string, kind?: Kind) => void;

const Ctx = createContext<ToastFn>(() => {});

/** Short messages at the bottom right (prototype .toast). At most 3 at a
 *  time; saved settings use the green edge, alerts the red one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [items, setItems] = useState<Item[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setItems((cur) => cur.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback<ToastFn>(
    (msg, kind = "ok") => {
      const id = next.current++;
      setItems((cur) => [...cur.slice(-2), { id, msg, kind }]);
      timers.current.set(id, setTimeout(() => dismiss(id), kind === "err" ? 6000 : 3500));
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach(clearTimeout);
  }, []);

  const value = useMemo(() => toast, [toast]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[80] flex max-w-[min(380px,calc(100vw-32px))] flex-col gap-2 max-[760px]:bottom-3 max-[760px]:left-3 max-[760px]:right-3 max-[760px]:max-w-none print:hidden">
        {items.map((x) => (
          <div key={x.id} role={x.kind === "err" ? "alert" : "status"} className={`toast flex items-start justify-between gap-3 ${x.kind === "err" ? "toast-err" : ""}`}>
            <span>{x.msg}</span>
            <button
              type="button"
              onClick={() => dismiss(x.id)}
              aria-label={t("toast.close")}
              className="-my-1 -mr-2 grid h-8 w-8 shrink-0 place-items-center rounded text-white/80 hover:text-white"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
