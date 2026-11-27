"use client";

import { useState } from "react";
import {
  compatibleUnits,
  costProduct,
  indexIngredients,
  recipeUnitFor,
} from "@/lib/costing/calc";
import type { Ingredient, Product, Unit } from "@/lib/costing/types";
import { useConfirm } from "../ui/ConfirmDialog";
import { parseNum, pct, positiveProblem, rm } from "./format";

type DraftLine = { key: number; ingredientId: string; quantity: string; unit: Unit };

/** One recipe line costing more than this (for the whole batch) is probably
 *  a unit mistake, e.g. 100 kg typed for 100 g. */
const SUSPICIOUS_LINE_RM = 20;

export default function ProductEditor({
  product,
  ingredients,
  target,
  onSave,
  onCancel,
}: {
  /** Null to create a new product. */
  product: Product | null;
  ingredients: Ingredient[];
  /** Healthy margin target in % (marginTarget(state)). */
  target: number;
  onSave: (p: Omit<Product, "id"> & { id?: string }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(product ? String(product.sellingPrice) : "");
  const [yieldStr, setYieldStr] = useState(product ? String(product.batchYield) : "1");
  const [nextKey, setNextKey] = useState(product?.recipe.length ?? 0);
  const [lines, setLines] = useState<DraftLine[]>(
    () => product?.recipe.map((l, i) => ({ key: i, ingredientId: l.ingredientId, quantity: String(l.quantity), unit: l.unit })) ?? [],
  );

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
  if (lines.some((l) => !byId.has(l.ingredientId))) problems.push("Replace or remove the deleted ingredient.");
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
    if (!first) return;
    setLines([...lines, { key: nextKey, ingredientId: first.id, quantity: "", unit: recipeUnitFor(first.packUnit) }]);
    setNextKey(nextKey + 1);
  }

  function setLine(key: number, patch: Partial<DraftLine>) {
    setLines(lines.map((l) => {
      if (l.key !== key) return l;
      const next = { ...l, ...patch };
      // Switching ingredient: the unit follows it (g, ml or its own count unit).
      if (patch.ingredientId) {
        const ing = byId.get(patch.ingredientId);
        if (ing) next.unit = recipeUnitFor(ing.packUnit);
      }
      return next;
    }));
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
    onSave({
      id: product?.id,
      name: name.trim(),
      sellingPrice: priceN as number,
      batchYield: yieldN as number,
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="field-label">
          Product name
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pandan Chiffon" />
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
      </div>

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
              <div key={l.key} className="flex flex-wrap items-center gap-2 border-b border-line pb-2">
                <select
                  aria-label="Ingredient"
                  className="field min-w-0 flex-1 basis-48"
                  value={l.ingredientId}
                  onChange={(e) => setLine(l.key, { ingredientId: e.target.value })}
                >
                  {!ing && <option value={l.ingredientId}>(deleted ingredient)</option>}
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
                  onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                  className="text-action px-1"
                  aria-label={`Remove ${ing?.name ?? "line"}`}
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
        <button type="button" onClick={addLine} disabled={ingredients.length === 0} className="text-action mt-2">
          Add ingredient or packaging
        </button>
        {ingredients.length === 0 && (
          <p className="mt-1 text-xs text-muted">Add an ingredient first in the Ingredients &amp; packaging tab.</p>
        )}
        {ingredients.length > 0 && lines.length === 0 && touched && (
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
          <button type="button" onClick={onCancel} className="btn">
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
