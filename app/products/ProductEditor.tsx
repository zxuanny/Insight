"use client";

import { useEffect, useState } from "react";
import {
  compatibleUnits,
  costProduct,
  indexIngredients,
  recipeUnitFor,
} from "@/lib/costing/calc";
import { CATEGORIES, UNITS, type Category, type Ingredient, type Product, type Unit } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { useConfirm } from "../ui/ConfirmDialog";
import { lineErrorText, parseNum, pct, positiveProblem, rm, signedPctText } from "./format";
import { clearDraft, loadDraft, saveDraft, type DraftLine, type ProductDraft } from "./productDraft";

/** One recipe line costing more than this (for the whole batch) is probably
 *  a unit mistake, e.g. 100 kg typed for 100 g. */
const SUSPICIOUS_LINE_RM = 20;

/** Select value that opens the inline "new ingredient" form. */
const NEW_INGREDIENT = "__new__";

function draftFromProduct(product: Product | null): ProductDraft {
  return {
    productId: product?.id ?? null,
    name: product?.name ?? "",
    price: product ? String(product.sellingPrice) : "",
    yieldStr: product ? String(product.batchYield) : "1",
    lines: product?.recipe.map((l, i) => ({ key: i, ingredientId: l.ingredientId, quantity: String(l.quantity), unit: l.unit })) ?? [],
    nextKey: product?.recipe.length ?? 0,
    rrp: product?.hqRecommendedPrice !== undefined ? String(product.hqRecommendedPrice) : "",
    weekly: product?.weeklySales !== undefined ? String(product.weeklySales) : "",
    category: product?.category ?? "other",
  };
}

const sameDraft = (a: ProductDraft, b: ProductDraft) =>
  a.name === b.name &&
  a.price === b.price &&
  (a.rrp ?? "") === (b.rrp ?? "") &&
  (a.weekly ?? "") === (b.weekly ?? "") &&
  (a.category ?? "other") === (b.category ?? "other") &&
  a.yieldStr === b.yieldStr &&
  JSON.stringify(a.lines.map(({ ingredientId, quantity, unit }) => [ingredientId, quantity, unit])) ===
    JSON.stringify(b.lines.map(({ ingredientId, quantity, unit }) => [ingredientId, quantity, unit]));

export default function ProductEditor({
  product,
  ingredients,
  target,
  onSave,
  onCancel,
  onDiscard,
  onCreateIngredient,
  franchise = false,
  otherNames = [],
}: {
  /** Null to create a new product. */
  product: Product | null;
  /** Names of the other saved products, to refuse a duplicate name. */
  otherNames?: string[];
  /** At the price used for costing (HQ supply price where it applies). */
  ingredients: Ingredient[];
  /** Franchise outlet: also asks for HQ's recommended price (optional). */
  franchise?: boolean;
  /** Healthy margin target in % (marginTarget(state)). */
  target: number;
  onSave: (p: Omit<Product, "id"> & { id?: string }) => void;
  /** Close without saving. `draftKept` is true when unsaved changes were kept as a draft. */
  onCancel: (draftKept: boolean) => void;
  /** Throw the unsaved changes away and close. */
  onDiscard: () => void;
  /** Save a new ingredient (from the recipe picker) and return its id. */
  onCreateIngredient: (i: Omit<Ingredient, "id">) => string;
}) {
  const { t } = useI18n();
  // Start from unsaved changes for this same product (or new product), if any.
  const [initial] = useState(() => {
    const saved = loadDraft();
    const fromProduct = draftFromProduct(product);
    const restored = saved && saved.productId === fromProduct.productId && !sameDraft(saved, fromProduct);
    return { draft: restored ? saved : fromProduct, restored: !!restored, fromProduct };
  });
  const [name, setName] = useState(initial.draft.name);
  const [price, setPrice] = useState(initial.draft.price);
  const [yieldStr, setYieldStr] = useState(initial.draft.yieldStr);
  const [nextKey, setNextKey] = useState(initial.draft.nextKey);
  const [lines, setLines] = useState<DraftLine[]>(initial.draft.lines);
  const [rrp, setRrp] = useState(initial.draft.rrp ?? "");
  const [weekly, setWeekly] = useState(initial.draft.weekly ?? "");
  const [category, setCategory] = useState<Category>(
    (CATEGORIES as readonly string[]).includes(initial.draft.category ?? "") ? (initial.draft.category as Category) : "other",
  );
  // Line whose "+ New ingredient" form is open.
  const [newFor, setNewFor] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // Per recipe line: text typed to narrow the ingredient list.
  const [pickQ, setPickQ] = useState<Record<number, string>>({});

  // Keep unsaved changes; drop the draft once it matches the saved product again.
  useEffect(() => {
    const current: ProductDraft = { productId: initial.fromProduct.productId, name, price, yieldStr, lines, nextKey, rrp, weekly, category };
    if (sameDraft(current, initial.fromProduct)) clearDraft();
    else saveDraft(current);
  }, [initial.fromProduct, name, price, yieldStr, lines, nextKey, rrp, weekly, category]);

  const byId = indexIngredients(ingredients);
  const priceN = parseNum(price);
  const yieldN = parseNum(yieldStr);

  // Every number must be above 0 (empty, 0, negative or not a number is
  // refused). Save stays disabled until all are fine, so nothing bad is saved.
  const rawPriceProblem = positiveProblem(price, t("pe.lblPrice"), t);
  // Plain wording for the most common case: empty, 0, negative or not a number.
  const priceProblem = rawPriceProblem && (priceN === null || priceN <= 0) ? t("pe.ePrice") : rawPriceProblem;
  const yieldProblem = positiveProblem(yieldStr, t("pe.yield"), t);
  const lineProblems = lines.map((l) =>
    positiveProblem(l.quantity, t("pe.lblQtyOf", { name: byId.get(l.ingredientId)?.name ?? t("pe.deletedName") }), t),
  );

  // Why Save is disabled. Shown once the form has been edited, or straight
  // away when editing an existing product.
  const problems: string[] = [];
  const dupName = otherNames.find((n) => n.trim().toLowerCase() === name.trim().toLowerCase());
  if (name.trim() === "") problems.push(t("pe.enterName"));
  else if (dupName) problems.push(t("pe.dupProduct", { name: dupName }));
  if (priceProblem) problems.push(priceProblem);
  if (yieldProblem) problems.push(yieldProblem);
  // Optional; when typed it must be a price above 0.
  const rrpProblem = franchise && rrp.trim() !== "" ? positiveProblem(rrp, t("pe.lblRrp"), t) : null;
  if (rrpProblem) problems.push(rrpProblem);
  // Optional; when typed it must be a number above 0.
  const weeklyProblem = weekly.trim() !== "" ? positiveProblem(weekly, t("wk.lbl"), t) : null;
  if (weeklyProblem) problems.push(weeklyProblem);
  if (lines.some((l) => l.ingredientId === "")) problems.push(t("pe.chooseEvery"));
  if (lines.some((l) => l.ingredientId !== "" && !byId.has(l.ingredientId))) {
    problems.push(t("pe.replaceDeleted"));
  }
  for (const p of lineProblems) if (p && !problems.includes(p)) problems.push(p);
  const valid = problems.length === 0;
  const touched = product !== null || name !== "" || price !== "" || yieldStr !== "1" || lines.length > 0;
  const nameProblem = name.trim() === "" ? t("pe.enterName") : dupName ? t("pe.dupProduct", { name: dupName }) : null;
  const fieldErr = (m: string | null, show: boolean) =>
    m && show ? <span className="text-xs font-normal text-loss">{m}</span> : null;

  const preview = costProduct(
    {
      id: product?.id ?? "draft",
      name,
      sellingPrice: priceN ?? 0,
      batchYield: yieldN && yieldN > 0 ? yieldN : 1,
      // One preview line per draft line (blank quantity counts as 0) so
      // preview.lines[i] matches lines[i].
      recipe: lines.map((l) => ({ ingredientId: l.ingredientId, quantity: parseNum(l.quantity) ?? 0, unit: l.unit })),
    },
    byId,
    target,
  );

  const { ask, dialog } = useConfirm();

  function addLine() {
    const first = ingredients[0];
    // No ingredients yet: start a line and open the new-ingredient form for it.
    setLines([
      ...lines,
      { key: nextKey, ingredientId: first?.id ?? "", quantity: "", unit: first ? recipeUnitFor(first.packUnit) : "g" },
    ]);
    if (!first) setNewFor(nextKey);
    setNextKey(nextKey + 1);
  }

  function setLine(key: number, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((l) => {
        if (l.key !== key) return l;
        const next = { ...l, ...patch };
        // Switching ingredient: the unit follows it (g, ml or its own count unit).
        if (patch.ingredientId && !patch.unit) {
          const ing = byId.get(patch.ingredientId);
          if (ing) next.unit = recipeUnitFor(ing.packUnit);
        }
        return next;
      }),
    );
  }

  function createIngredient(key: number, ing: Omit<Ingredient, "id">) {
    const id = onCreateIngredient(ing);
    setLine(key, { ingredientId: id, unit: recipeUnitFor(ing.packUnit) });
    setNewFor(null);
  }

  // Unsaved changes differ from the saved product (or from an empty form).
  const dirty = !sameDraft(
    { productId: initial.fromProduct.productId, name, price, yieldStr, lines, nextKey, rrp, weekly, category },
    initial.fromProduct,
  );

  /** Cancel keeps the draft (it is already saved as you type). */
  function cancel() {
    onCancel(dirty);
  }

  function discard() {
    clearDraft();
    onDiscard();
  }

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    // Probable unit mistakes: ask before saving, never block.
    const bigLines = preview.lines.filter((l) => l.cost !== null && l.cost > SUSPICIOUS_LINE_RM);
    const costOverPrice = preview.hasRecipe && priceN !== null && preview.costPerItem > priceN;
    if (bigLines.length > 0 || costOverPrice) {
      const bigUnits = new Set(bigLines.map((l) => l.unit));
      const hint = bigUnits.has("kg") ? t("pe.hintKg") : bigUnits.has("l") ? t("pe.hintL") : "";
      const ok = await ask({
        title: t("pe.warnTitle", { hint }),
        body: (
          <ul className="flex flex-col gap-1">
            {costOverPrice && (
              <li>
                {t("pe.warnCost", { cost: rm(preview.costPerItem), price: rm(priceN as number) })}
              </li>
            )}
            {bigLines.map((l, i) => (
              <li key={i}>
                {t("pe.warnLine", { name: l.ingredientName, qty: l.quantity, unit: l.unit, cost: rm(l.cost as number) })}
              </li>
            ))}
          </ul>
        ),
        confirmLabel: t("pe.saveAnyway"),
        cancelLabel: t("pe.goBack"),
      });
      if (!ok) { setSaving(false); return; }
    }
    clearDraft();
    onSave({
      id: product?.id,
      name: name.trim(),
      sellingPrice: priceN as number,
      batchYield: yieldN as number,
      // Kept as-is in SME mode (field hidden), so switching back loses nothing.
      category,
      weeklySales: weekly.trim() === "" ? undefined : (parseNum(weekly) as number),
      hqRecommendedPrice: franchise ? (rrp.trim() === "" ? undefined : (parseNum(rrp) as number)) : product?.hqRecommendedPrice,
      recipe: lines.map((l) => ({
        ingredientId: l.ingredientId,
        quantity: parseNum(l.quantity) as number,
        unit: l.unit,
      })),
    });
  }

  const foods = ingredients.filter((i) => !i.isPackaging);
  const packaging = ingredients.filter((i) => i.isPackaging);

  return (
    <div>
      <h2 id="product-dialog-title" className="font-display text-[21px] font-bold leading-tight">
        {product ? t("pe.edit", { name: product.name }) : t("pe.new")}
      </h2>
      <p className="mb-4 mt-1 text-[13.5px] text-muted">{t("mc.newSub")}</p>
      {(initial.restored || dirty) && (
        <p className="-mt-2 mb-4 text-xs text-muted" role="status">
          {initial.restored ? t("pe.restored") : t("mc.draftSavedShort")}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="field-label">
          {t("pe.name")}
          <input
            className="field"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("pe.namePh")}
            aria-invalid={touched && !!nameProblem}
          />
          {fieldErr(nameProblem, touched)}
        </label>
        <label className="field-label">
          {t("pe.category")}
          <select className="field" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`cat.${c}` as "cat.rice")}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label">
          {t("pe.price")}
          <input
            className="field"
            inputMode="decimal"
            value={price}
            aria-invalid={touched && !!priceProblem}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0.00"
          />
          {fieldErr(priceProblem, touched)}
        </label>
        <label className="field-label">
          {t("pe.yield")}
          <input
            className="field"
            inputMode="decimal"
            value={yieldStr}
            aria-invalid={!!yieldProblem}
            onChange={(e) => setYieldStr(e.target.value)}
          />
          {fieldErr(yieldProblem, true)}
        </label>
        {franchise && (
          <label className="field-label">
            {t("pe.rrp")}
            <input
              className="field"
              inputMode="decimal"
              value={rrp}
              aria-invalid={!!rrpProblem}
              onChange={(e) => setRrp(e.target.value)}
              placeholder={t("pe.rrpPh")}
            />
          </label>
        )}
      </div>
      <label className="field-label mt-3 max-w-md">
        {t("wk.label")}
        <input
          className="field w-40"
          inputMode="decimal"
          value={weekly}
          aria-invalid={!!weeklyProblem}
          aria-describedby="weekly-help"
          onChange={(e) => setWeekly(e.target.value)}
          placeholder={t("wk.ph")}
        />
        <span id="weekly-help" className="font-normal">
          {t("wk.help")}
        </span>
      </label>
      {franchise && priceN !== null && priceN > 0 && parseNum(rrp) !== null && (parseNum(rrp) as number) > 0 && (
        <p className="mt-2 text-xs text-muted">
          {t("pe.rrpLine", {
            sell: rm(priceN),
            rrp: rm(parseNum(rrp) as number),
            diff: signedPctText(priceN, parseNum(rrp) as number, t),
          })}
        </p>
      )}

      <fieldset className="mt-5">
        <legend className="mb-2 text-xs text-muted">
          {t("pe.recipe")}
        </legend>
        {lines.length === 0 && <p className="mb-2 text-sm text-muted">{t("pe.noLines")}</p>}
        <div className="flex flex-col gap-2">
          {lines.map((l, idx) => {
            const ing = byId.get(l.ingredientId);
            const units = ing ? compatibleUnits(ing.packUnit) : [l.unit];
            const lc = preview.lines[idx];
            const pq = (pickQ[l.key] ?? "").trim().toLowerCase();
            const match = (i: Ingredient) => !pq || i.id === l.ingredientId || i.name.toLowerCase().includes(pq);
            return (
              <div key={l.key} className="border-b border-line pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    aria-label={t("pe.searchIng")}
                    placeholder={t("pe.searchIng")}
                    autoComplete="off"
                    className="field w-36"
                    value={pickQ[l.key] ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPickQ((m) => ({ ...m, [l.key]: v }));
                      const hits = ingredients.filter((i) => v.trim() && i.name.toLowerCase().includes(v.trim().toLowerCase()));
                      if (hits.length === 1) setLine(l.key, { ingredientId: hits[0].id });
                    }}
                  />
                  <select
                    aria-label={t("pe.ingredient")}
                    className="field min-w-0 flex-1 basis-48"
                    value={newFor === l.key ? NEW_INGREDIENT : l.ingredientId}
                    onChange={(e) => {
                      if (e.target.value === NEW_INGREDIENT) setNewFor(l.key);
                      else {
                        setNewFor((k) => (k === l.key ? null : k));
                        setLine(l.key, { ingredientId: e.target.value });
                      }
                    }}
                  >
                    {l.ingredientId === "" && <option value="">{t("pe.choose")}</option>}
                    {l.ingredientId !== "" && !ing && <option value={l.ingredientId}>{t("line.deleted")}</option>}
                    <option value={NEW_INGREDIENT}>{t("pe.newIng")}</option>
                    <optgroup label={t("pe.groupIng")}>
                      {foods.filter(match).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </optgroup>
                    {packaging.some(match) && (
                      <optgroup label={t("pe.groupPack")}>
                        {packaging.filter(match).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                      </optgroup>
                    )}
                  </select>
                  <input
                    aria-label={t("pe.qty")}
                    className="field w-24 text-right"
                    inputMode="decimal"
                    value={l.quantity}
                    aria-invalid={l.quantity !== "" && !!lineProblems[idx]}
                    onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                    placeholder={t("pe.qtyPh")}
                  />
                  <select
                    aria-label={t("ing.unit")}
                    className="field w-20"
                    value={l.unit}
                    onChange={(e) => setLine(l.key, { unit: e.target.value as Unit })}
                  >
                    {units.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <span className="w-24 text-right text-sm text-muted">
                    {lc && parseNum(l.quantity) !== null ? (lc.cost === null ? <span className="text-loss">{lc.error && lineErrorText(lc.error, t)}</span> : rm(lc.cost)) : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLines(lines.filter((x) => x.key !== l.key));
                      if (newFor === l.key) setNewFor(null);
                    }}
                    className="text-action px-1"
                    aria-label={t("pe.removeAria", { name: ing?.name ?? t("pe.line") })}
                  >
                    {t("common.remove")}
                  </button>
                </div>
                {newFor === l.key && (
                  <NewIngredientInline
                    existing={ingredients}
                    onAdd={(i) => createIngredient(l.key, i)}
                    onCancel={() => setNewFor(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
        <button type="button" onClick={addLine} className="text-action mt-2">
          {t("pe.addLine")}
        </button>
        {lines.length === 0 && touched && (
          <p className="mt-1 text-xs text-muted">{t("pe.addOne")}</p>
        )}
      </fieldset>

      {touched && problems.length > 0 && (
        <ul className="mt-4 flex flex-col gap-0.5 text-xs text-loss" aria-live="polite">
          {problems.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm">
          {t("pe.costPerItem")}{" "}
          <strong className="text-base font-semibold">{preview.hasRecipe ? rm(preview.costPerItem) : "—"}</strong>
          <span className="mx-2 text-muted">·</span>
          {t("pe.margin")}{" "}
          <strong className={`text-base font-semibold ${preview.lowMargin ? "text-loss" : ""}`}>
            {pct(preview.marginPct)}
          </strong>
          {preview.lowMargin && <span className="text-loss"> {t("pe.below", { target })}</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          {dirty && (
            <button type="button" onClick={discard} className="btn text-loss">
              {t("mc.draftDiscard")}
            </button>
          )}
          <button type="button" onClick={cancel} className="btn">
            {t("common.cancel")}
          </button>
          <button type="button" onClick={save} disabled={!valid || saving} className="btn btn-primary" aria-describedby={!valid ? "pe-cant-save" : undefined}>
            {t("pe.save")}
          </button>
        </div>
      </div>
      {!valid && (
        <p id="pe-cant-save" className="mt-2 text-right text-xs text-loss">
          {t("pe.cantSave", { reason: problems[0] })}
        </p>
      )}
      {dialog}
    </div>
  );
}

/** Small form under a recipe line: add an ingredient without leaving the
 *  product. Same rules as the Ingredients tab (every number above 0). */
function NewIngredientInline({
  existing,
  onAdd,
  onCancel,
}: {
  existing: Ingredient[];
  onAdd: (i: Omit<Ingredient, "id">) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [size, setSize] = useState("");
  const [unit, setUnit] = useState<Unit>("g");
  const [isPackaging, setIsPackaging] = useState(false);
  const [tried, setTried] = useState(false);

  const duplicate = existing.find((i) => i.name.trim().toLowerCase() === name.trim().toLowerCase());
  const problems: string[] = [];
  if (name.trim() === "") problems.push(t("ing.enterName"));
  else if (duplicate) problems.push(t("pe.dup", { name: duplicate.name }));
  const pp = positiveProblem(price, t("ing.packPrice"), t);
  const sp = positiveProblem(size, t("ing.packSize"), t);
  if (pp) problems.push(pp);
  if (sp) problems.push(sp);

  function add() {
    setTried(true);
    if (problems.length > 0) return;
    onAdd({
      name: name.trim(),
      purchasePrice: parseNum(price) as number,
      packSize: parseNum(size) as number,
      packUnit: unit,
      isPackaging: isPackaging || undefined,
    });
  }

  return (
    <div className="mt-2 rounded-md border border-line bg-cream/60 p-3" role="group" aria-label={t("pe.newIngAria")}>
      <p className="mb-2 text-xs font-semibold text-muted">{t("pe.newIngTitle")}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="field-label col-span-2 sm:col-span-1">
          {t("ing.name")}
          <input
            className="field"
            value={name}
            maxLength={60}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            placeholder={t("pe.namePhSantan")}
          />
        </label>
        <label className="field-label">
          {t("ing.youPay")}
          <input
            className="field"
            inputMode="decimal"
            value={price}
            aria-invalid={tried && !!pp}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label className="field-label">
          {t("ing.packSize")}
          <input
            className="field"
            inputMode="decimal"
            value={size}
            aria-invalid={tried && !!sp}
            onChange={(e) => setSize(e.target.value)}
          />
        </label>
        <label className="field-label">
          {t("ing.unit")}
          <select className="field" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
        <label className="col-span-2 flex min-h-10 items-center gap-2 self-end text-sm sm:col-span-1">
          <input
            type="checkbox"
            className="h-4 w-4 accent-crust"
            checked={isPackaging}
            onChange={(e) => setIsPackaging(e.target.checked)}
          />
          {t("ing.badgePack")}
        </label>
      </div>
      {tried && problems.length > 0 && (
        <ul className="mt-2 flex flex-col gap-0.5 text-xs text-loss" aria-live="polite">
          {problems.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn btn-sm">
          {t("common.cancel")}
        </button>
        <button type="button" onClick={add} className="btn btn-sm btn-primary">
          {t("pe.addIngredient")}
        </button>
      </div>
    </div>
  );
}
