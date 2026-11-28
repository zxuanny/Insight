"use client";

import { useEffect, useState } from "react";
import {
  compatibleUnits,
  costProduct,
  indexIngredients,
  recipeUnitFor,
} from "@/lib/costing/calc";
import { UNITS, type Ingredient, type Product, type Unit } from "@/lib/costing/types";
import { useConfirm } from "../ui/ConfirmDialog";
import { parseNum, pct, positiveProblem, rm, signedPctText } from "./format";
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
  };
}

const sameDraft = (a: ProductDraft, b: ProductDraft) =>
  a.name === b.name &&
  a.price === b.price &&
  (a.rrp ?? "") === (b.rrp ?? "") &&
  a.yieldStr === b.yieldStr &&
  JSON.stringify(a.lines.map(({ ingredientId, quantity, unit }) => [ingredientId, quantity, unit])) ===
    JSON.stringify(b.lines.map(({ ingredientId, quantity, unit }) => [ingredientId, quantity, unit]));

export default function ProductEditor({
  product,
  ingredients,
  target,
  onSave,
  onCancel,
  onCreateIngredient,
  franchise = false,
}: {
  /** Null to create a new product. */
  product: Product | null;
  /** At the price used for costing (HQ supply price where it applies). */
  ingredients: Ingredient[];
  /** Franchise outlet: also asks for HQ's recommended price (optional). */
  franchise?: boolean;
  /** Healthy margin target in % (marginTarget(state)). */
  target: number;
  onSave: (p: Omit<Product, "id"> & { id?: string }) => void;
  onCancel: () => void;
  /** Save a new ingredient (from the recipe picker) and return its id. */
  onCreateIngredient: (i: Omit<Ingredient, "id">) => string;
}) {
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
  // Line whose "+ New ingredient" form is open.
  const [newFor, setNewFor] = useState<number | null>(null);

  // Keep unsaved changes; drop the draft once it matches the saved product again.
  useEffect(() => {
    const current: ProductDraft = { productId: initial.fromProduct.productId, name, price, yieldStr, lines, nextKey, rrp };
    if (sameDraft(current, initial.fromProduct)) clearDraft();
    else saveDraft(current);
  }, [initial.fromProduct, name, price, yieldStr, lines, nextKey, rrp]);

  const byId = indexIngredients(ingredients);
  const priceN = parseNum(price);
  const yieldN = parseNum(yieldStr);

  // Every number must be above 0 (empty, 0, negative or not a number is
  // refused). Save stays disabled until all are fine, so nothing bad is saved.
  const priceProblem = positiveProblem(price, "Selling price");
  const yieldProblem = positiveProblem(yieldStr, "Items per batch");
  const lineProblems = lines.map((l) =>
    positiveProblem(l.quantity, `Quantity of ${byId.get(l.ingredientId)?.name ?? "the deleted ingredient"}`),
  );

  // Why Save is disabled. Shown once the form has been edited, or straight
  // away when editing an existing product.
  const problems: string[] = [];
  if (name.trim() === "") problems.push("Enter a product name.");
  if (priceProblem) problems.push(priceProblem);
  if (yieldProblem) problems.push(yieldProblem);
  // Optional; when typed it must be a price above 0.
  const rrpProblem = franchise && rrp.trim() !== "" ? positiveProblem(rrp, "HQ recommended price") : null;
  if (rrpProblem) problems.push(rrpProblem);
  if (lines.some((l) => l.ingredientId === "")) problems.push("Choose an ingredient for every recipe line.");
  if (lines.some((l) => l.ingredientId !== "" && !byId.has(l.ingredientId))) {
    problems.push("Replace or remove the deleted ingredient.");
  }
  for (const p of lineProblems) if (p && !problems.includes(p)) problems.push(p);
  const valid = problems.length === 0;
  const touched = product !== null || name !== "" || price !== "" || yieldStr !== "1" || lines.length > 0;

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

  function cancel() {
    clearDraft();
    onCancel();
  }

  async function save() {
    if (!valid) return;
    // Probable unit mistakes: ask before saving, never block.
    const bigLines = preview.lines.filter((l) => l.cost !== null && l.cost > SUSPICIOUS_LINE_RM);
    const costOverPrice = preview.hasRecipe && priceN !== null && preview.costPerItem > priceN;
    if (bigLines.length > 0 || costOverPrice) {
      const bigUnits = new Set(bigLines.map((l) => l.unit));
      const hint = bigUnits.has("kg") ? " Did you mean grams?" : bigUnits.has("l") ? " Did you mean millilitres?" : "";
      const ok = await ask({
        title: `This looks too high.${hint}`,
        body: (
          <ul className="flex flex-col gap-1">
            {costOverPrice && (
              <li>
                Cost per item {rm(preview.costPerItem)} is more than the selling price {rm(priceN as number)}.
              </li>
            )}
            {bigLines.map((l, i) => (
              <li key={i}>
                {l.ingredientName}: {l.quantity} {l.unit} costs {rm(l.cost as number)} for the batch.
              </li>
            ))}
          </ul>
        ),
        confirmLabel: "Save anyway",
        cancelLabel: "Go back",
      });
      if (!ok) return;
    }
    clearDraft();
    onSave({
      id: product?.id,
      name: name.trim(),
      sellingPrice: priceN as number,
      batchYield: yieldN as number,
      // Kept as-is in SME mode (field hidden), so switching back loses nothing.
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
    <div className="card p-5 sm:p-6">
      <h3 className="section-title mb-4">{product ? `Edit ${product.name}` : "New product"}</h3>
      {initial.restored && (
        <p className="-mt-2 mb-4 text-xs text-muted" role="status">
          Your unsaved changes were kept. Cancel to discard them.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="field-label">
          Product name
          <input
            className="field"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Pandan Chiffon"
          />
        </label>
        <label className="field-label">
          Selling price per item (RM)
          <input
            className="field"
            inputMode="decimal"
            value={price}
            aria-invalid={touched && !!priceProblem}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0.00"
          />
        </label>
        <label className="field-label">
          Items per batch
          <input
            className="field"
            inputMode="decimal"
            value={yieldStr}
            aria-invalid={!!yieldProblem}
            onChange={(e) => setYieldStr(e.target.value)}
          />
        </label>
        {franchise && (
          <label className="field-label">
            HQ recommended price (RM, optional)
            <input
              className="field"
              inputMode="decimal"
              value={rrp}
              aria-invalid={!!rrpProblem}
              onChange={(e) => setRrp(e.target.value)}
              placeholder="e.g. 6.90"
            />
          </label>
        )}
      </div>
      {franchise && priceN !== null && priceN > 0 && parseNum(rrp) !== null && (parseNum(rrp) as number) > 0 && (
        <p className="mt-2 text-xs text-muted">
          You sell at {rm(priceN)}, HQ recommends {rm(parseNum(rrp) as number)} (
          {signedPctText(priceN, parseNum(rrp) as number)}). HQ prices are recommendations; the price is your decision.
        </p>
      )}

      <fieldset className="mt-5">
        <legend className="mb-2 text-xs text-muted">
          Recipe for one batch. Include packaging: per item × items per batch.
        </legend>
        {lines.length === 0 && <p className="mb-2 text-sm text-muted">No recipe lines yet.</p>}
        <div className="flex flex-col gap-2">
          {lines.map((l, idx) => {
            const ing = byId.get(l.ingredientId);
            const units = ing ? compatibleUnits(ing.packUnit) : [l.unit];
            const lc = preview.lines[idx];
            return (
              <div key={l.key} className="border-b border-line pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Ingredient"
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
                    {l.ingredientId === "" && <option value="">Choose an ingredient</option>}
                    {l.ingredientId !== "" && !ing && <option value={l.ingredientId}>(deleted ingredient)</option>}
                    <option value={NEW_INGREDIENT}>+ New ingredient…</option>
                    <optgroup label="Ingredients">
                      {foods.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </optgroup>
                    {packaging.length > 0 && (
                      <optgroup label="Packaging">
                        {packaging.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                      </optgroup>
                    )}
                  </select>
                  <input
                    aria-label="Quantity"
                    className="field w-24 text-right"
                    inputMode="decimal"
                    value={l.quantity}
                    aria-invalid={l.quantity !== "" && !!lineProblems[idx]}
                    onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                    placeholder="Qty"
                  />
                  <select
                    aria-label="Unit"
                    className="field w-20"
                    value={l.unit}
                    onChange={(e) => setLine(l.key, { unit: e.target.value as Unit })}
                  >
                    {units.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <span className="w-24 text-right text-sm text-muted">
                    {lc && parseNum(l.quantity) !== null ? (lc.cost === null ? <span className="text-loss">{lc.error}</span> : rm(lc.cost)) : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLines(lines.filter((x) => x.key !== l.key));
                      if (newFor === l.key) setNewFor(null);
                    }}
                    className="text-action px-1"
                    aria-label={`Remove ${ing?.name ?? "line"}`}
                  >
                    Remove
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
          Add ingredient or packaging
        </button>
        {lines.length === 0 && touched && (
          <p className="mt-1 text-xs text-muted">Add at least one ingredient to see the cost.</p>
        )}
      </fieldset>

      {touched && problems.length > 0 && (
        <ul className="mt-4 flex flex-col gap-0.5 text-xs text-loss" aria-live="polite">
          {problems.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm">
          Cost per item{" "}
          <strong className="text-base font-semibold">{preview.hasRecipe ? rm(preview.costPerItem) : "—"}</strong>
          <span className="mx-2 text-muted">·</span>
          Margin{" "}
          <strong className={`text-base font-semibold ${preview.lowMargin ? "text-loss" : ""}`}>
            {pct(preview.marginPct)}
          </strong>
          {preview.lowMargin && <span className="text-loss"> (below {target}%)</span>}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={cancel} className="btn">
            Cancel
          </button>
          <button type="button" onClick={save} disabled={!valid} className="btn btn-primary">
            Save product
          </button>
        </div>
      </div>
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
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [size, setSize] = useState("");
  const [unit, setUnit] = useState<Unit>("g");
  const [isPackaging, setIsPackaging] = useState(false);
  const [tried, setTried] = useState(false);

  const duplicate = existing.find((i) => i.name.trim().toLowerCase() === name.trim().toLowerCase());
  const problems: string[] = [];
  if (name.trim() === "") problems.push("Enter a name.");
  else if (duplicate) problems.push(`${duplicate.name} is already in the list. Choose it instead.`);
  const pp = positiveProblem(price, "Pack price");
  const sp = positiveProblem(size, "Pack size");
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
    <div className="mt-2 rounded-md border border-line bg-cream/60 p-3" role="group" aria-label="New ingredient">
      <p className="mb-2 text-xs font-semibold text-muted">New ingredient: what you pay per pack</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="field-label col-span-2 sm:col-span-1">
          Name
          <input
            className="field"
            value={name}
            maxLength={60}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Santan"
          />
        </label>
        <label className="field-label">
          You pay (RM)
          <input
            className="field"
            inputMode="decimal"
            value={price}
            aria-invalid={tried && !!pp}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label className="field-label">
          Pack size
          <input
            className="field"
            inputMode="decimal"
            value={size}
            aria-invalid={tried && !!sp}
            onChange={(e) => setSize(e.target.value)}
          />
        </label>
        <label className="field-label">
          Unit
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
          Packaging
        </label>
      </div>
      {tried && problems.length > 0 && (
        <ul className="mt-2 flex flex-col gap-0.5 text-xs text-loss" aria-live="polite">
          {problems.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn btn-sm">
          Cancel
        </button>
        <button type="button" onClick={add} className="btn btn-sm btn-primary">
          Add ingredient
        </button>
      </div>
    </div>
  );
}
