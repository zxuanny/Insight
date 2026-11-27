"use client";

import Link from "next/link";
import { useState } from "react";

const KEY = "lakulaba.firstVisitNote.dismissed";

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * First-visit note on Home: the products shown are an example bakery, not the
 * visitor's own. Shown only while every product is still the untouched
 * example and the note has not been dismissed. English with a Bahasa Melayu
 * line. Rendered only after the costing state has loaded (client side), so
 * reading localStorage here can't cause a hydration mismatch.
 */
export default function FirstVisitNote({ show }: { show: boolean }) {
  const [dismissed, setDismissed] = useState(wasDismissed);
  if (!show || dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      // Can't remember it: the note just hides for this visit.
    }
  }

  return (
    <aside
      aria-label="About this example"
      className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm"
    >
      <div className="flex flex-col gap-1">
        <p>
          This is an example bakery so you can explore. Clear it on the{" "}
          <Link href="/products" className="text-action text-sm">
            Products page
          </Link>{" "}
          to add your own.
        </p>
        <p lang="ms" className="text-muted">
          Ini contoh kedai roti supaya anda boleh mencuba. Kosongkan di{" "}
          <Link href="/products" className="text-action text-sm">
            halaman Products
          </Link>{" "}
          untuk tambah produk anda sendiri.
        </p>
      </div>
      <button type="button" onClick={dismiss} className="btn btn-sm">
        Got it · Faham
      </button>
    </aside>
  );
}
