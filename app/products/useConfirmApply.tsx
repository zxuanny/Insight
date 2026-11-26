"use client";

import { useCallback, useState } from "react";

/** Shared "ask, save, confirm" flow behind What-if "Use this price" and
 *  Pricing advice "Apply": a confirm dialog, the save, then a success message
 *  announced to screen readers (render it with <ApplyStatus />). */
export function useConfirmApply() {
  const [message, setMessage] = useState<string | null>(null);
  const run = useCallback((question: string, apply: () => void, success: string): boolean => {
    if (!window.confirm(question)) return false;
    apply();
    setMessage(success);
    return true;
  }, []);
  return { message, run };
}

export function ApplyStatus({ message }: { message: string | null }) {
  return (
    <p role="status" className="text-sm text-gain-strong empty:hidden">
      {message}
    </p>
  );
}
