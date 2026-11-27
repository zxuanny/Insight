"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export type ConfirmOptions = {
  title: string;
  /** Extra lines under the title (plain text or nodes). */
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** "danger" colours the confirm button for deletes and resets. */
  tone?: "default" | "danger";
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

/**
 * In-app replacement for window.confirm(): `await ask({...})` resolves true
 * on the confirm button, false on cancel, Escape or a click on the backdrop.
 * Render `dialog` once in the component. Uses <dialog>.showModal(), so focus
 * stays inside and the page behind is inert while it is open.
 */
export function useConfirm() {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...opts, resolve })),
    [],
  );
  const close = useCallback(
    (ok: boolean) => {
      pending?.resolve(ok);
      setPending(null);
    },
    [pending],
  );
  const dialog = pending ? <ConfirmDialog {...pending} onClose={close} /> : null;
  return { ask, dialog };
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  tone = "default",
  onClose,
}: ConfirmOptions & { onClose: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    confirmRef.current?.focus();
    return () => {
      if (d.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      // Escape fires "cancel": treat it as "no" and let React unmount it.
      onCancel={(e) => {
        e.preventDefault();
        onClose(false);
      }}
      // A click on the backdrop lands on the <dialog> element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(false);
      }}
      className="card m-auto w-[min(26rem,calc(100vw-2rem))] p-0 text-ink backdrop:bg-espresso/40"
    >
      <div className="p-5">
        <h2 id="confirm-title" className="section-title">
          {title}
        </h2>
        {body && <div className="mt-2 text-sm text-muted">{body}</div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn" onClick={() => onClose(false)}>
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"}`}
            onClick={() => onClose(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
