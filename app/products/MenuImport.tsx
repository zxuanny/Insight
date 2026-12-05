"use client";

import { useRef, useState } from "react";
import {
  MENU_SCAN_MAX_BYTES,
  MENU_SCAN_TYPES,
  parsePrice,
  planImport,
  type MenuScanErrorCode,
  type MenuScanResponse,
  type PriceSource,
  type ReviewItem,
} from "@/lib/costing/menuScan";
import { CATEGORIES, type Category, type Ingredient, type MarketRef, type Product } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import MarginPill from "../ui/MarginPill";
import { useIsPhone } from "../ui/useIsPhone";
import { rm } from "./format";

function fileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Photos are shrunk to this many pixels on the long side before upload:
 *  plenty for reading a menu, and well under the 4 MB limit. */
const PHOTO_MAX_PX = 2000;

async function shrinkPhoto(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_MAX_PX / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

const SOURCE_PILL: Record<PriceSource, string> = {
  yours: "pill-good",
  kpdn: "pill-good",
  estimate: "pill-warn",
  none: "pill-bad",
};

/** Errors with their own message; the rest say "could not be read". */
const SHOWN_ERRORS: MenuScanErrorCode[] = ["missing_key", "too_large", "unsupported", "no_items", "rate_limit", "timeout", "network"];

type Phase ={ step: "choose"; error?: MenuScanErrorCode } | { step: "reading" } | { step: "review"; model: string };

/**
 * "Add product" dialog: drag and drop (or browse for) a menu file and press
 * Upload, take a photo on a phone, or type one product in yourself.
 * A read menu becomes a review list: each item with its price, its guessed
 * ingredients and what they cost (owner's price, KPDN price or AI estimate),
 * and the margin. Ticked items are added with their ingredients.
 */
export default function MenuImport({
  ingredients,
  markets,
  marketSource,
  target,
  onManual,
  onAdd,
  onCancel,
}: {
  /** The owner's ingredients as costing sees them (HQ prices applied). */
  ingredients: Ingredient[];
  markets: MarketRef[];
  marketSource: string;
  target: number;
  onManual: () => void;
  /** New ingredients carry temporary ids ("new:..."); the products refer to them. */
  onAdd: (newIngredients: Ingredient[], products: Omit<Product, "id">[]) => void;
  onCancel: () => void;
}) {
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState<Phase>({ step: "choose" });
  const [items, setItems] = useState<ReviewItem[]>([]);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  /** The file chosen by Browse or drag-and-drop, sent when Upload is pressed. */
  const [picked, setPicked] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  /** dragenter/dragleave also fire for child elements; count them so the
   *  highlight doesn't flicker while the pointer moves over the icon. */
  const dragDepth = useRef(0);
  const isPhone = useIsPhone();

  /** Checks a chosen or dropped file before it is kept for upload. Pictures
   *  are shrunk before sending, so only a PDF can be refused for size here. */
  function pick(file: File | undefined) {
    if (!file) return;
    if (!MENU_SCAN_TYPES.includes(file.type)) {
      setPicked(null);
      return setPhase({ step: "choose", error: "unsupported" });
    }
    if (!/^image\//.test(file.type) && file.size > MENU_SCAN_MAX_BYTES) {
      setPicked(null);
      return setPhase({ step: "choose", error: "too_large" });
    }
    setPhase({ step: "choose" });
    setPicked(file);
  }

  async function read(file: File | undefined) {
    if (!file) return;
    if (!MENU_SCAN_TYPES.includes(file.type)) return setPhase({ step: "choose", error: "unsupported" });
    setPhase({ step: "reading" });
    const blob = await shrinkPhoto(file);
    if (blob.size > MENU_SCAN_MAX_BYTES) return setPhase({ step: "choose", error: "too_large" });

    const form = new FormData();
    form.set("file", blob, file.name || "menu");
    form.set("language", lang);
    let res: MenuScanResponse;
    try {
      const r = await fetch("/api/menu-scan", { method: "POST", body: form });
      res = (await r.json()) as MenuScanResponse;
    } catch {
      return setPhase({ step: "choose", error: "network" });
    }
    if (!res.ok) return setPhase({ step: "choose", error: res.error });
    setPicked(null);
    setItems(res.items.map((i) => ({ ...i, include: true, priceText: i.sellingPrice === null ? "" : i.sellingPrice.toFixed(2) })));
    setPhase({ step: "review", model: res.modelName });
  }

  const set = (idx: number, patch: Partial<ReviewItem>) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  const fileInputs = (
    <>
      <input
        ref={uploadRef}
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );

  if (phase.step === "reading") {
    return (
      <div aria-live="polite" aria-busy="true">
        <h2 id="product-dialog-title" className="font-display text-[21px] font-bold leading-tight">
          {t("mscan.title")}
        </h2>
        <p className="mt-6 mb-4 flex items-center gap-3 text-[15px]">
          <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-line border-t-crust motion-reduce:animate-none" aria-hidden="true" />
          {t("mscan.reading")}
        </p>
      </div>
    );
  }

  if (phase.step === "choose") {
    const pickedIsImage = picked ? /^image\//.test(picked.type) : false;
    return (
      <div>
        {fileInputs}
        <h2 id="product-dialog-title" className="font-display text-[21px] font-bold leading-tight">
          {t("mscan.title")}
        </h2>
        <p className="mt-1.5 text-[14.5px] text-muted">{t("mscan.intro")}</p>
        {phase.error && (
          <p role="alert" className="notice notice-err mt-3">
            {t(`mscan.err.${SHOWN_ERRORS.includes(phase.error) ? phase.error : "other"}` as "mscan.err.other")}
          </p>
        )}

        <section aria-labelledby="mscan-upload-title" className="mt-4">
          <h3 id="mscan-upload-title" className="text-[15px] font-semibold">
            {t("mscan.upload")}
          </h3>
          {/* The whole zone opens the file picker; dropping a file on it works too. */}
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              dragDepth.current += 1;
              setDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }}
            onDragLeave={() => {
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (dragDepth.current === 0) setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              dragDepth.current = 0;
              setDragging(false);
              pick(e.dataTransfer.files?.[0]);
            }}
            aria-describedby="mscan-upload-rules"
            className={`mt-2.5 flex min-h-[168px] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors motion-reduce:transition-none ${
              dragging ? "border-crust bg-crust-soft" : "border-field/70 bg-cream/40 hover:border-crust hover:bg-hover"
            }`}
          >
            <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="text-crust">
              <path d="M7 18.5h-.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.6 8.6 4.5 4.5 0 0 1 17.5 18.5H17" />
              <path d="M12 12.5v8M8.8 15.5 12 12.3l3.2 3.2" />
            </svg>
            <span className="text-[14.5px]">
              {dragging ? (
                t("mscan.dropHere")
              ) : (
                <>
                  {t("mscan.drop")} <span className="font-semibold text-link underline underline-offset-2">{t("mscan.browse")}</span>
                </>
              )}
            </span>
          </button>
          <p id="mscan-upload-rules" className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[12.5px] text-muted">
            <span>{t("mscan.formats")}</span>
            <span>{t("mscan.maxSize")}</span>
          </p>

          {picked && (
            <div className="mt-3 flex items-center gap-3 rounded-[10px] border border-line bg-surface p-3" aria-live="polite">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-crust-soft text-[11px] font-bold uppercase text-accent" aria-hidden="true">
                {pickedIsImage ? "IMG" : "PDF"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold" title={picked.name}>
                  {picked.name || t("mscan.untitled")}
                </span>
                <span className="block text-[12.5px] text-muted">
                  {fileSize(picked.size)} · {t("mscan.ready")}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setPicked(null)}
                aria-label={t("mscan.remove", { name: picked.name || t("mscan.untitled") })}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {isPhone ? (
              <button type="button" className="text-action text-[14px]" onClick={() => cameraRef.current?.click()}>
                {t("mscan.photo")}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn btn-primary" disabled={!picked} onClick={() => void read(picked ?? undefined)}>
              {t("mscan.uploadBtn")}
            </button>
          </div>
        </section>

        <p className="my-4 flex items-center gap-3 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          {t("mscan.or")}
          <span className="h-px flex-1 bg-line" />
        </p>

        <button
          type="button"
          onClick={onManual}
          className="flex w-full items-center gap-3 rounded-[10px] border border-line p-3.5 text-left hover:border-tan hover:bg-hover"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-crust">
            <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
            <path d="M13.5 6.5l4 4" />
          </svg>
          <span>
            <span className="block font-semibold">{t("mscan.manual")}</span>
            <span className="mt-0.5 block text-[13.5px] text-muted">{t("mscan.manualSub")}</span>
          </span>
        </button>

        <div className="mt-5 flex justify-end">
          <button type="button" className="btn" onClick={onCancel}>
            {t("common.cancel")}
          </button>
        </div>
      </div>
    );
  }

  // Review
  const plan = planImport(items, ingredients, markets, target);
  const chosen = items.filter((i) => i.include && i.name.trim());

  function add() {
    const p = planImport(chosen, ingredients, markets, target);
    onAdd(p.newIngredients, p.items.map((x) => x.product));
  }

  return (
    <div>
      <h2 id="product-dialog-title" className="font-display text-[21px] font-bold leading-tight">
        {t("mscan.reviewTitle")}
      </h2>
      <p className="mt-1.5 text-[14.5px] text-muted">{t(items.length === 1 ? "mscan.reviewSub.one" : "mscan.reviewSub.other", { n: items.length })}</p>

      <ul className="mt-4 flex flex-col gap-3">
        {plan.items.map(({ item, lines, costing }, idx) => {
          const price = parsePrice(item.priceText);
          const costed = costing.hasRecipe;
          return (
            <li key={idx} className={`rounded-[10px] border border-line p-3.5 ${item.include ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex items-center gap-2 self-center">
                  <input type="checkbox" className="h-5 w-5" checked={item.include} onChange={(e) => set(idx, { include: e.target.checked })} />
                  <span className="sr-only">{t("mscan.include", { name: item.name })}</span>
                </label>
                <label className="field-label min-w-[160px] flex-1">
                  {t("mscan.itemName")}
                  <input className="field" value={item.name} maxLength={60} onChange={(e) => set(idx, { name: e.target.value })} />
                </label>
                <label className="field-label w-[130px]">
                  {t("pe.category")}
                  <select className="field" value={item.category} onChange={(e) => set(idx, { category: e.target.value as Category })}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t(`cat.${c}` as "cat.rice")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field-label w-[120px]">
                  {t("mscan.price")}
                  <input
                    className="field"
                    inputMode="decimal"
                    value={item.priceText}
                    aria-invalid={item.include && price === null ? "true" : undefined}
                    onChange={(e) => set(idx, { priceText: e.target.value })}
                  />
                </label>
              </div>
              {item.sellingPrice === null && price === null && <p className="mt-1.5 text-[13px] text-loss">{t("mscan.noPrice")}</p>}

              <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
                <span>
                  {t("mscan.costLine", { cost: costed ? rm(costing.costPerItem) : "—" })}
                  {costed && price !== null && ` · ${t("mscan.profitLine", { profit: rm(costing.grossProfit) })}`}
                </span>
                <MarginPill value={costed ? costing.marginPct : null} target={target} />
              </p>

              <details className="mt-2">
                <summary className="cursor-pointer text-[13.5px] text-link">
                  {t(lines.length === 1 ? "mscan.ingCount.one" : "mscan.ingCount.other", { n: lines.length })}
                </summary>
                {lines.length === 0 ? (
                  <p className="mt-2 text-[13.5px] text-muted">{t("mscan.noIngredients")}</p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="ledger text-[13.5px]">
                      <thead>
                        <tr>
                          <th scope="col">{t("mscan.colIng")}</th>
                          <th scope="col">{t("mscan.colQty")}</th>
                          <th scope="col">{t("mscan.colPrice")}</th>
                          <th scope="col" className="num">{t("mscan.colCost")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((l, j) => {
                          // costing.lines holds only the priced lines, in the same order.
                          const k = lines.slice(0, j).filter((x) => x.ingredientId !== null).length;
                          const cost = l.ingredientId === null ? null : costing.lines[k]?.cost;
                          return (
                            <tr key={j}>
                              <td>{l.line.name}</td>
                              <td>
                                {l.line.quantity} {l.line.unit}
                              </td>
                              <td>
                                <span className={`pill ${SOURCE_PILL[l.source]}`}>{t(`mscan.src.${l.source}`)}</span>
                              </td>
                              <td className="num">{cost == null ? "—" : rm(cost)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </details>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-[13px] text-muted">{t("mscan.priceNote", { source: markets.length > 0 ? marketSource : t("pc.notAvailable") })}</p>
      <p className="mt-1 text-[13px] text-muted">{t("mscan.qtyNote", { model: phase.model })}</p>

      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button type="button" className="btn" onClick={() => setPhase({ step: "choose" })}>
          {t("mscan.back")}
        </button>
        <button type="button" className="btn btn-primary" disabled={chosen.length === 0} onClick={add}>
          {t(chosen.length === 1 ? "mscan.addN.one" : "mscan.addN.other", { n: chosen.length })}
        </button>
      </div>
    </div>
  );
}
