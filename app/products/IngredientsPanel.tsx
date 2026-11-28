"use client";

import { useState, type ReactNode } from "react";
import { compareWithMarket, convert, effectiveIngredient, hqVsMarket, usesHqPrice } from "@/lib/costing/calc";
import { UNITS, type Ingredient, type MarketRef, type Unit } from "@/lib/costing/types";
import { packLabel, parseNum, positiveProblem, rm, shortDate, unitPriceLabel } from "./format";

type Draft = {
  id?: string;
  name: string;
  price: string;
  packSize: string;
  packUnit: Unit;
  isPackaging: boolean;
  marketGroup: string;
  /** Franchise: HQ supply price per pack as typed ("" = not from HQ). */
  hq: string;
  /** Saved HQ price, kept unchanged when the form is used in SME mode. */
  savedHq?: number;
};

function IngredientForm({
  initial,
  markets,
  franchise,
  onSave,
  onCancel,
}: {
  initial: Draft;
  markets: MarketRef[];
  franchise: boolean;
  onSave: (d: Omit<Ingredient, "id"> & { id?: string }) => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const price = parseNum(d.price);
  const size = parseNum(d.packSize);
  const priceProblem = positiveProblem(d.price, "Pack price");
  const sizeProblem = positiveProblem(d.packSize, "Pack size");
  const hqProblem = franchise && d.hq.trim() !== "" ? positiveProblem(d.hq, "HQ supply price") : null;
  // Why Save is disabled, once the form has been edited. Save stays disabled
  // while any of these remain, so an empty, 0 or negative value is never saved.
  const problems: string[] = [];
  if (d.name.trim() === "") problems.push("Enter a name.");
  if (priceProblem) problems.push(priceProblem);
  if (sizeProblem) problems.push(sizeProblem);
  if (hqProblem) problems.push(hqProblem);
  const valid = problems.length === 0;
  const touched = !!d.id || d.name !== "" || d.price !== "" || d.packSize !== "";

  return (
    <div className="card p-5 sm:p-6">
      <h3 className="section-title mb-4">{d.id ? `Edit ${initial.name}` : "New ingredient or packaging"}</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="field-label col-span-2">
          Name
          <input className="field" value={d.name} maxLength={60} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="e.g. Butter" />
        </label>
        <label className="field-label">
          You pay (RM)
          <input
            className="field"
            inputMode="decimal"
            value={d.price}
            aria-invalid={touched && !!priceProblem}
            onChange={(e) => setD({ ...d, price: e.target.value })}
          />
        </label>
        <label className="field-label">
          Pack size
          <input
            className="field"
            inputMode="decimal"
            value={d.packSize}
            aria-invalid={touched && !!sizeProblem}
            onChange={(e) => setD({ ...d, packSize: e.target.value })}
          />
        </label>
        {franchise && (
          <label className="field-label col-span-2 sm:col-span-1">
            HQ supply price (RM per pack, optional)
            <input
              className="field"
              inputMode="decimal"
              value={d.hq}
              aria-invalid={!!hqProblem}
              aria-describedby="hq-price-help"
              onChange={(e) => setD({ ...d, hq: e.target.value })}
              placeholder="if HQ supplies it"
            />
            <span id="hq-price-help" className="font-normal">
              When set, this is your cost for this item.
            </span>
          </label>
        )}
        <label className="field-label">
          Unit
          <select className="field" value={d.packUnit} onChange={(e) => setD({ ...d, packUnit: e.target.value as Unit })}>
            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
        <label className="field-label col-span-2 sm:col-span-3">
          Compare with market price (PriceCatcher)
          <select className="field" value={d.marketGroup} onChange={(e) => setD({ ...d, marketGroup: e.target.value })}>
            <option value="">No market match</option>
            {markets.map((m) => (
              <option key={m.group} value={m.group}>{m.name} ({m.unitLabel})</option>
            ))}
          </select>
        </label>
        <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-crust" checked={d.isPackaging} onChange={(e) => setD({ ...d, isPackaging: e.target.checked })} />
          Packaging (box, bag, cup…)
        </label>
      </div>
      {touched && problems.length > 0 && (
        <ul className="mt-3 flex flex-col gap-0.5 text-xs text-loss" aria-live="polite">
          {problems.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" onClick={onCancel} className="btn">
          Cancel
        </button>
        <button
          type="button"
          disabled={!valid}
          onClick={() =>
            onSave({
              id: d.id,
              name: d.name.trim(),
              purchasePrice: price as number,
              packSize: size as number,
              packUnit: d.packUnit,
              isPackaging: d.isPackaging || undefined,
              marketGroup: d.marketGroup || undefined,
              hqSupplyPrice: franchise ? (d.hq.trim() === "" ? undefined : (parseNum(d.hq) as number)) : d.savedHq,
            })
          }
          className="btn btn-primary"
        >
          Save
        </button>
      </div>
    </div>
  );
}

function MarketCell({
  ing,
  market,
  onUse,
  fromHq,
}: {
  ing: Ingredient;
  market: MarketRef | undefined;
  onUse: (m: MarketRef) => void;
  /** Franchise, HQ-supplied: compare HQ's price; no "Use market price". */
  fromHq: boolean;
}) {
  if (!ing.marketGroup) return <span className="text-muted">—</span>;
  if (!market) return <span className="text-xs text-muted">No current market price</span>;
  if (fromHq) {
    const hq = hqVsMarket(ing, market);
    const r = hq === null ? null : Math.round(hq);
    return (
      <div className="flex flex-col items-start gap-1">
        <span>
          {rm(market.price)} / {market.unitLabel}
          {market.asOf && <span className="text-xs text-muted"> · {shortDate(market.asOf)}</span>}
        </span>
        {r !== null && (
          <span className={`text-xs ${r > 0 ? "text-loss" : r < 0 ? "text-gain" : "text-muted"}`}>
            {r === 0
              ? `HQ charges about the market price for ${ing.name.toLowerCase()}`
              : `HQ charges ${Math.abs(r)}% ${r > 0 ? "more" : "less"} than the market for ${ing.name.toLowerCase()}`}
          </span>
        )}
      </div>
    );
  }
  const diff = compareWithMarket(ing, market);
  const convertible =
    market.packSize !== null && market.packUnit !== null && convert(1, ing.packUnit, market.packUnit) !== null;
  const same =
    convertible && ing.purchasePrice === market.price && ing.packSize === market.packSize && ing.packUnit === market.packUnit;

  return (
    <div className="flex flex-col items-start gap-1">
      <span>
        {rm(market.price)} / {market.unitLabel}
        {market.asOf && <span className="text-xs text-muted"> · {shortDate(market.asOf)}</span>}
      </span>
      {diff !== null && Math.abs(diff) >= 0.05 && (
        <span className={`text-xs ${diff > 0 ? "text-loss" : "text-gain"}`}>
          You pay {Math.abs(diff).toFixed(1)}% {diff > 0 ? "more" : "less"} than market
        </span>
      )}
      {convertible ? (
        <button type="button" onClick={() => onUse(market)} disabled={same} className="btn btn-sm">
          {same ? "Using market price" : "Use market price"}
        </button>
      ) : (
        <span className="text-xs text-muted">Unit {market.unitLabel} doesn’t match {ing.packUnit}</span>
      )}
    </div>
  );
}

export default function IngredientsPanel({
  ingredients,
  markets,
  usage,
  onSave,
  onDelete,
  franchise = false,
}: {
  ingredients: Ingredient[];
  markets: MarketRef[];
  /** Product names using each ingredient id. */
  usage: Map<string, string[]>;
  onSave: (i: Omit<Ingredient, "id"> & { id?: string }) => void;
  onDelete: (id: string) => void;
  /** Franchise outlet: HQ supply prices are shown, edited and used as cost. */
  franchise?: boolean;
}) {
  const [editing, setEditing] = useState<Draft | null>(null);
  // Ingredient whose Delete was tapped while it is still used in recipes.
  const [blocked, setBlocked] = useState<string | null>(null);
  const marketByGroup = new Map(markets.map((m) => [m.group, m]));

  const toDraft = (i: Ingredient): Draft => ({
    id: i.id,
    name: i.name,
    price: String(i.purchasePrice),
    packSize: String(i.packSize),
    packUnit: i.packUnit,
    isPackaging: !!i.isPackaging,
    marketGroup: i.marketGroup ?? "",
    hq: i.hqSupplyPrice !== undefined ? String(i.hqSupplyPrice) : "",
    savedHq: i.hqSupplyPrice,
  });

  function applyMarketPrice(ing: Ingredient, m: MarketRef) {
    if (m.packSize === null || m.packUnit === null) return;
    onSave({ ...ing, purchasePrice: m.price, packSize: m.packSize, packUnit: m.packUnit });
  }

  const sorted = [...ingredients].sort(
    (a, b) => Number(!!a.isPackaging) - Number(!!b.isPackaging) || a.name.localeCompare(b.name),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted">
          What you pay per pack. Market prices are only for comparison. They never change your prices unless you
          click “Use market price”.
          {franchise && " Items with an HQ supply price are costed at HQ’s price and compared with the market."}
        </p>
        <button
          type="button"
          onClick={() => setEditing({ name: "", price: "", packSize: "", packUnit: "g", isPackaging: false, marketGroup: "", hq: "" })}
          className="btn btn-primary"
        >
          Add ingredient
        </button>
      </div>

      {editing && (
        <IngredientForm
          key={editing.id ?? "new"}
          initial={editing}
          markets={markets}
          franchise={franchise}
          onSave={(i) => { onSave(i); setEditing(null); }}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className="card overflow-x-auto">
        <table className="ledger md:min-w-[760px]">
          <thead>
            <tr>
              <th scope="col">Ingredient</th>
              <th scope="col" className="num hidden md:table-cell">You pay</th>
              <th scope="col" className="num hidden md:table-cell">Unit cost</th>
              <th scope="col" className="hidden md:table-cell">Market price</th>
              <th scope="col" className="hidden md:table-cell">Used in</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((i) => {
              const usedBy = usage.get(i.id) ?? [];
              // HQ-supplied (franchise): HQ's price is the cost shown and used.
              const fromHq = usesHqPrice(i, franchise);
              const eff = effectiveIngredient(i, franchise);
              return (
                <tr key={i.id}>
                  <td>
                    <span className="font-medium">{i.name}</span>
                    <span className="ml-2 inline-flex gap-1">
                      {i.isPackaging && <Badge>Packaging</Badge>}
                      {fromHq && <Badge>HQ supply</Badge>}
                    </span>
                    {/* Small screens: the other columns fold in here. */}
                    <span className="mt-1 block text-xs text-muted md:hidden">
                      {fromHq && "HQ "}
                      {rm(eff.purchasePrice)} / {packLabel(i.packSize, i.packUnit)} · {unitPriceLabel(eff)}
                    </span>
                    <span id={`used-${i.id}`} className="mt-0.5 block text-xs text-muted md:hidden">
                      {usedBy.length === 0 ? "Not used in any product" : `Used in: ${usedBy.join(", ")}`}
                    </span>
                    {blocked === i.id && usedBy.length > 0 && (
                      <span role="alert" className="mt-1 block text-xs text-loss">
                        Can’t delete {i.name}: it is used in {usedBy.join(", ")}. Remove it from those recipes first.
                      </span>
                    )}
                    {i.marketGroup && (
                      <span className="mt-1.5 block text-sm md:hidden">
                        <MarketCell ing={i} market={marketByGroup.get(i.marketGroup)} onUse={(m) => applyMarketPrice(i, m)} fromHq={fromHq} />
                      </span>
                    )}
                  </td>
                  <td className="num hidden md:table-cell">
                    {fromHq && <span className="text-xs text-muted">HQ </span>}
                    {rm(eff.purchasePrice)} / {packLabel(i.packSize, i.packUnit)}
                  </td>
                  <td className="num hidden text-muted md:table-cell">{unitPriceLabel(eff)}</td>
                  <td className="hidden md:table-cell">
                    <MarketCell
                      ing={i}
                      market={i.marketGroup ? marketByGroup.get(i.marketGroup) : undefined}
                      onUse={(m) => applyMarketPrice(i, m)}
                      fromHq={fromHq}
                    />
                  </td>
                  <td id={`used-md-${i.id}`} className="hidden max-w-[14rem] text-xs text-muted md:table-cell">
                    {usedBy.length === 0 ? "—" : usedBy.join(", ")}
                  </td>
                  <td className="num px-2 md:px-4">
                    <button type="button" onClick={() => setEditing(toDraft(i))} className="text-action px-1.5">
                      Edit
                    </button>
                    {/* Still tappable when in use (aria-disabled, not disabled), so a
                        tap explains why instead of doing nothing. */}
                    <button
                      type="button"
                      aria-disabled={usedBy.length > 0}
                      aria-describedby={usedBy.length > 0 ? `used-${i.id} used-md-${i.id}` : undefined}
                      onClick={() => {
                        if (usedBy.length > 0) setBlocked(i.id);
                        else onDelete(i.id); // asks first (in-app dialog)
                      }}
                      className={`text-action px-1.5 ${usedBy.length > 0 ? "cursor-not-allowed !text-muted opacity-55" : ""}`}
                    >
                      Delete
                    </button>
                    {blocked === i.id && usedBy.length > 0 && (
                      <span role="alert" className="mt-1 hidden max-w-[12rem] text-left text-xs text-loss md:block">
                        Used in {usedBy.join(", ")}. Remove it from those recipes first.
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-muted">No ingredients yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Plain tag. "red" is only for problems that cost money (e.g. recipe can't be costed). */
export function Badge({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "red" }) {
  return <span className={`tag ${tone === "red" ? "tag-loss" : ""}`}>{children}</span>;
}
