"use client";

import { useCallback, useState } from "react";
import { useConfirm, type ConfirmOptions } from "../ui/ConfirmDialog";

/** Shared "ask, save, confirm" flow behind What-if "Use this price" and
 *  Pricing advice "Apply": an in-app confirm dialog (render `dialog`), the
 *  save, then a success message announced to screen readers (render it with
 *  <ApplyStatus />). `run` resolves true if the change was saved. */
export function useConfirmApply() {
  const [message, setMessage] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const run = useCallback(
    async (question: ConfirmOptions, apply: () => void, success: string): Promise<boolean> => {
      if (!(await ask(question))) return false;
      apply();
      setMessage(success);
      return true;
    },
    [ask],
  );
  return { message, run, dialog };
}

export function ApplyStatus({ message }: { message: string | null }) {
  return (
    <p role="status" className="text-sm text-gain-strong empty:hidden">
      {message}
    </p>
  );
}
