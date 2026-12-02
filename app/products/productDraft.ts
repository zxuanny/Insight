import { isUnit } from "@/lib/costing/calc";
import type { Unit } from "@/lib/costing/types";

/**
 * The product form's unsaved changes, kept in localStorage so they survive a
 * tab switch, a trip to another page, a reload or the phone closing the tab.
 * One draft at a time: a new product (productId null) or one product's edit.
 * Cleared on Save and on Cancel.
 */
export type DraftLine = { key: number; ingredientId: string; quantity: string; unit: Unit };
export type ProductDraft = {
  productId: string | null;
  name: string;
  price: string;
  yieldStr: string;
  lines: DraftLine[];
  nextKey: number;
  /** Franchise: HQ recommended price as typed ("" = none). Missing in older drafts. */
  rrp?: string;
  /** Weekly sales estimate as typed ("" = none). Missing in older drafts. */
  weekly?: string;
  /** Category key; missing in older drafts. */
  category?: string;
};

const KEY = "lakulaba.productDraft.v1";

function isDraft(x: unknown): x is ProductDraft {
  if (!x || typeof x !== "object") return false;
  const d = x as ProductDraft;
  return (
    (d.productId === null || typeof d.productId === "string") &&
    typeof d.name === "string" &&
    typeof d.price === "string" &&
    typeof d.yieldStr === "string" &&
    typeof d.nextKey === "number" &&
    (d.rrp === undefined || typeof d.rrp === "string") &&
    (d.weekly === undefined || typeof d.weekly === "string") &&
    (d.category === undefined || typeof d.category === "string") &&
    Array.isArray(d.lines) &&
    d.lines.every(
      (l) => typeof l.key === "number" && typeof l.ingredientId === "string" && typeof l.quantity === "string" && isUnit(l.unit),
    )
  );
}

export function loadDraft(): ProductDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: ProductDraft): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // Storage full or blocked: the draft just isn't kept.
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
