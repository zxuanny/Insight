"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A dialog like the prototype's .dlg: centred card over a dimmed backdrop.
 * Uses <dialog>.showModal(), so focus stays inside and the page behind is
 * inert. Escape and the close button call `onClose`; a click on the backdrop
 * does NOT close it, so a half-filled form is never lost by a stray tap.
 */
export default function Modal({
  labelledBy,
  onClose,
  children,
  wide = false,
}: {
  /** id of the heading inside `children` that names the dialog. */
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[calc(100vh-2rem)] w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border border-line bg-surface p-[18px] text-ink shadow-[0_12px_40px_rgb(46_29_18/0.25)] backdrop:bg-[rgb(46_29_18/0.45)] sm:p-6 ${
        wide ? "max-w-[720px]" : "max-w-[560px]"
      }`}
    >
      {children}
    </dialog>
  );
}
