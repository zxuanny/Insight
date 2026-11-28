"use client";

import Link from "next/link";
import { useState } from "react";
import type { BusinessType } from "@/lib/costing/types";
import { BusinessTypePicker } from "./BusinessType";

const KEY = "lakulaba.firstVisitNote.dismissed";

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

const EXAMPLE = {
  bakery: {
    en: "This is an example bakery so you can explore.",
    ms: "Ini contoh kedai roti supaya anda boleh mencuba.",
  },
  franchise: {
    en: "This is an example franchise outlet so you can explore.",
    ms: "Ini contoh outlet francais supaya anda boleh mencuba.",
  },
} as const;

/**
 * First visit on Home, English with a Bahasa Melayu line:
 *  - until a business type is chosen: "What kind of shop do you run?" with
 *    SME / franchise outlet buttons (also changeable later on Products);
 *  - while every product is still the untouched example and the note has not
 *    been dismissed: the products shown are an example, not the visitor's own.
 * Rendered only after the costing state has loaded (client side), so reading
 * localStorage here can't cause a hydration mismatch.
 */
export default function FirstVisitNote({
  showExample,
  exampleKind,
  businessType,
  onChooseType,
}: {
  showExample: boolean;
  exampleKind: "bakery" | "franchise";
  /** Undefined = not chosen yet. */
  businessType: BusinessType | undefined;
  onChooseType: (t: BusinessType) => void;
}) {
  const [dismissed, setDismissed] = useState(wasDismissed);
  const askType = businessType === undefined;
  const example = showExample && !dismissed;
  if (!askType && !example) return null;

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
      aria-label="Welcome"
      className="flex flex-col gap-3 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm"
    >
      {askType && (
        <div className="flex flex-col gap-2">
          <p id="first-type-label" className="font-semibold">
            What kind of shop do you run? · <span lang="ms">Apakah jenis perniagaan anda?</span>
          </p>
          <BusinessTypePicker value={undefined} onChange={onChooseType} labelledBy="first-type-label" />
          <p className="text-xs text-muted">
            You can change this later on the Products page. ·{" "}
            <span lang="ms">Anda boleh menukarnya kemudian di halaman Products.</span>
          </p>
        </div>
      )}
      {example && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <p>
              {EXAMPLE[exampleKind].en} Clear it on the{" "}
              <Link href="/products" className="text-action text-sm">
                Products page
              </Link>{" "}
              to add your own.
            </p>
            <p lang="ms" className="text-muted">
              {EXAMPLE[exampleKind].ms} Kosongkan di{" "}
              <Link href="/products" className="text-action text-sm">
                halaman Products
              </Link>{" "}
              untuk tambah produk anda sendiri.
            </p>
          </div>
          <button type="button" onClick={dismiss} className="btn btn-sm">
            Got it · Faham
          </button>
        </div>
      )}
    </aside>
  );
}
