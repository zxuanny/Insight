"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  costAll,
  effectiveIngredients,
  isFranchise,
  isOutlier,
  marginSummary,
  marginTarget,
  monthlyGross,
  priceForTargetMargin,
} from "@/lib/costing/calc";
import { notifyOn, pricingTarget, roundingStep, pricingStrategy } from "@/lib/costing/settings";
import { newId, useCostingState } from "@/lib/costing/store";
import { CATEGORIES, type Category, type Ingredient, type MarketRef, type Product } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { HqNote } from "../ui/BusinessType";
import { useConfirm } from "../ui/ConfirmDialog";
import CostBar from "../ui/CostBar";
import Kpi from "../ui/Kpi";
import MarginPill from "../ui/MarginPill";
import Modal from "../ui/Modal";
import { useToast } from "../ui/Toast";
import PriorityPill from "../ui/PriorityPill";
import ProductIcon from "../ui/ProductIcon";
import { useDataActions } from "../ui/useDataActions";
import CostBreakdown from "./CostBreakdown";
import IngredientsPanel from "./IngredientsPanel";
import MenuImport from "./MenuImport";
import PriceChangeAlert, { priceChangeFor, type PriceChange } from "./PriceChangeAlert";
import ProductEditor from "./ProductEditor";
import { clearDraft, loadDraft } from "./productDraft";
import { lineErrorText, pct, rm, rm0, signedPctText } from "./format";
import { priorityOf } from "@/lib/costing/calc";
import { warnPoints } from "@/lib/costing/settings";

/** Table cell that stacks into a labelled row on phones (.rt in globals.css). */
function Td({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <td data-label={label} className={className}>
      {children}
    </td>
  );
}

/**
 * Menu Costing, laid out like the prototype: header, three numbers, a
 * searchable product list with category tabs and cost bars next to the
 * selected product's detail (ingredients, cost breakdown, three boxes and a
 * pricing suggestion), then the ingredient prices below. Add / Edit open the
 * product form in a dialog; its unsaved changes are still kept as a draft.
 */
export default function MenuCosting({ markets, marketSource }: { markets: MarketRef[]; marketSource: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const { state, update } = useCostingState();
  const { ask, dialog } = useConfirm();
  const { loadSample } = useDataActions(ask);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"all" | Category>("all");
  const [sortBy, setSortBy] = useState<"margin" | "name" | "price">("margin");
  const [selId, setSelId] = useState<string | null>(null);
  // Product being edited in the dialog: undefined = closed, null = new product.
  // Unsaved changes are kept as a draft (see productDraft.ts); a banner offers
  // to continue or discard it, so the form never reopens by itself.
  const [editingId, setEditingId] = useState<string | null | undefined>(undefined);
  // "Add product" (and /products?add=1) first asks how: read a menu with AI,
  // or type one in.
  const [adding, setAdding] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("add") === "1",
  );
  const toast = useToast();
  // Last ingredient price change and its effect on margins (until dismissed).
  const [priceChange, setPriceChange] = useState<PriceChange | null>(null);

  if (!state) return <p className="text-sm text-muted">{t("common.loading")}</p>;

  const target = marginTarget(state);
  const warn = warnPoints(state);
  const step = roundingStep(state);
  const pTarget = pricingTarget(state, target);
  const cushion = pricingStrategy(state) === "cushion";
  const franchise = isFranchise(state);
  const costings = costAll(state);
  const costingById = new Map(costings.map((c) => [c.productId, c]));
  const { average: avgMargin } = marginSummary(costings);
  const lowCount = costings.filter((c) => c.lowMargin && !isOutlier(c)).length;
  const costIngredients = effectiveIngredients(state);

  const editing: Product | null | undefined =
    editingId === undefined ? undefined : editingId === null ? null : state.products.find((p) => p.id === editingId);
  const setEditing = (p: Product | null | undefined) => setEditingId(p === undefined ? undefined : p === null ? null : p.id);

  const catOf = (p: Product): Category => p.category ?? "other";
  const needle = q.trim().toLowerCase();
  // Lowest margin first; products without a margin (no recipe or price) on top,
  // since they need attention.
  const shown = [...state.products]
    .filter((p) => (cat === "all" || catOf(p) === cat) && (!needle || p.name.toLowerCase().includes(needle)))
    .sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "price") return (b.sellingPrice ?? 0) - (a.sellingPrice ?? 0);
      return (costingById.get(a.id)?.marginPct ?? -Infinity) - (costingById.get(b.id)?.marginPct ?? -Infinity);
    });
  const selected = shown.find((p) => p.id === selId) ?? shown[0];
  const sc = selected ? costingById.get(selected.id) : undefined;

  const usage = new Map<string, string[]>();
  for (const p of state.products) {
    for (const l of p.recipe) {
      const names = usage.get(l.ingredientId) ?? [];
      if (!names.includes(p.name)) usage.set(l.ingredientId, [...names, p.name]);
    }
  }

  function saveProduct(p: Omit<Product, "id"> & { id?: string }) {
    const id = p.id ?? newId("prd");
    update((s) => ({
      ...s,
      products: p.id
        ? s.products.map((x) => (x.id === p.id ? { ...p, id: x.id, demo: undefined } : x))
        : [...s.products, { ...p, id }],
    }));
    setSelId(id);
    setEditing(undefined);
    toast(t("mc.productSaved"));
  }

  /** Save an ingredient; returns its id (a new one for a new ingredient). */
  function saveIngredient(i: Omit<Ingredient, "id"> & { id?: string }): string {
    const id = i.id ?? newId("ing");
    update((s) => ({
      ...s,
      ingredients: i.id
        ? s.ingredients.map((x) => (x.id === i.id ? { ...i, id: x.id, demo: undefined } : x))
        : [...s.ingredients, { ...i, id }],
    }));
    return id;
  }

  /** Add the items read from a menu. New ingredients arrive with temporary
   *  ids ("new:...") that the products' recipes refer to. */
  function importMenu(newIngredients: Ingredient[], products: Omit<Product, "id">[]) {
    const ids = new Map(newIngredients.map((i) => [i.id, newId("ing")]));
    const added = products.map((p) => ({
      ...p,
      id: newId("prd"),
      recipe: p.recipe.map((l) => ({ ...l, ingredientId: ids.get(l.ingredientId) ?? l.ingredientId })),
    }));
    update((s) => ({
      ...s,
      ingredients: [...s.ingredients, ...newIngredients.map((i) => ({ ...i, id: ids.get(i.id)! }))],
      products: [...s.products, ...added],
    }));
    setCat("all");
    setQ("");
    if (added[0]) setSelId(added[0].id);
    setAdding(false);
  }

  async function deleteProduct(p: Product) {
    const ok = await ask({
      title: t("pc.delTitle", { name: p.name }),
      body: t("pc.delBody"),
      confirmLabel: t("common.delete"),
      cancelLabel: t("common.cancel"),
      tone: "danger",
    });
    if (ok) update((s) => ({ ...s, products: s.products.filter((x) => x.id !== p.id) }));
  }

  function pick(id: string) {
    setSelId(id);
    // On a phone the detail is below the list: bring it into view.
    if (window.matchMedia("(max-width: 900px)").matches) {
      requestAnimationFrame(() => document.getElementById("product-detail")?.scrollIntoView({ block: "start", behavior: "smooth" }));
    }
  }

  // A draft left behind by Cancel / Escape / closing the tab. Ignored if its
  // product has since been deleted.
  const draft = editing === undefined ? loadDraft() : null;
  const draftProduct = draft && draft.productId !== null ? state.products.find((p) => p.id === draft.productId) : undefined;
  const showDraft = !!draft && (draft.productId === null || !!draftProduct);

  /** Close the form. Unsaved changes stay as a draft, and a message says so. */
  function closeEditor(draftKept: boolean) {
    setEditing(undefined);
    if (draftKept) toast(t("mc.draftSaved"));
  }
  function discardDraft() {
    clearDraft();
    setEditing(undefined);
    toast(t("mc.draftDiscarded"));
  }

  const catTabs: ("all" | Category)[] = ["all", ...CATEGORIES];
  const count = (c: "all" | Category) => (c === "all" ? state.products.length : state.products.filter((p) => catOf(p) === c).length);

  return (
    <div className="flex flex-col gap-[18px]">
      <div>
        <h1 className="page-title">{t("nav.costing")}</h1>
        <p className="mt-1.5 text-[15.5px] text-muted">{t("mc.sub")}</p>
        <div className="mt-3.5 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            {t("dash.addProduct")}
          </button>
        </div>
      </div>

      {franchise && <HqNote />}

      <dl className="grid grid-cols-3 gap-[14px] max-[760px]:grid-cols-2 max-[420px]:grid-cols-1">
        <Kpi accent="brown" label={t("pc.kpiProducts")} value={String(state.products.length)} />
        <Kpi accent="green" label={t("pc.kpiAvg")} value={pct(avgMargin)} />
        <Kpi accent="red" label={t("pc.kpiBelow", { target })} value={lowCount} tone={lowCount > 0 ? "loss" : undefined} />
      </dl>

      {priceChange && (
        <PriceChangeAlert
          change={priceChange}
          onDismiss={() => setPriceChange(null)}
          onAdvice={() => router.push("/products?tab=ai")}
        />
      )}

      {showDraft && draft && (
        <div className="notice notice-info flex flex-wrap items-center justify-between gap-x-4 gap-y-2" role="status">
          <span>
            {t("mc.draftBanner", { name: draft.name.trim() || draftProduct?.name || t("mc.draftUnnamed") })}
          </span>
          <span className="flex gap-3">
            <button type="button" className="text-action" onClick={() => setEditing(draft.productId === null ? null : draftProduct)}>
              {t("mc.draftContinue")}
            </button>
            <button
              type="button"
              className="text-action"
              onClick={() => {
                clearDraft();
                toast(t("mc.draftDiscarded"));
                setEditing(undefined);
              }}
            >
              {t("mc.draftDiscard")}
            </button>
          </span>
        </div>
      )}

      {state.products.length === 0 ? (
        <div className="card p-7 text-center text-muted">
          <p>{t("mc.noProducts")}</p>
          <p className="mt-1 text-sm">{t("mc.emptyHelp")}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              {t("dash.addProduct")}
            </button>
            <button type="button" className="btn" onClick={() => loadSample(franchise ? "franchise" : "restaurant")}>
              {t("pc.loadSample")}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-[18px] max-[900px]:grid-cols-1">
          {/* Left: search, category tabs, product list with cost bars */}
          <section className="card p-5 max-[760px]:p-[15px]" aria-label={t("pc.colProduct")}>
            <label className="field-label text-[13.5px]">
              {t("mc.search")}
              <input
                className="field"
                type="search"
                value={q}
                placeholder={t("mc.searchPh")}
                autoComplete="off"
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <label className="field-label mt-2 text-[13.5px]">
              {t("mc.sortLabel")}
              <select className="field" value={sortBy} onChange={(e) => setSortBy(e.target.value as "margin" | "name" | "price")}>
                <option value="margin">{t("mc.sortMargin")}</option>
                <option value="name">{t("mc.sortName")}</option>
                <option value="price">{t("mc.sortPrice")}</option>
              </select>
            </label>
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("mc.catLabel")}>
              {catTabs.map((c) => (
                <button key={c} type="button" className="tab" aria-pressed={cat === c} onClick={() => setCat(c)}>
                  {t(`cat.${c}` as "cat.all")} ({count(c)})
                </button>
              ))}
            </div>
            <ul className="mt-2.5 flex flex-col gap-1">
              {shown.length === 0 && <li className="p-2.5 text-sm text-muted">{t("mc.noMatch")}</li>}
              {shown.map((p, idx) => {
                const c = costingById.get(p.id)!;
                const on = selected?.id === p.id;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => pick(p.id)}
                      aria-current={on ? "true" : undefined}
                      className={`grid w-full grid-cols-[36px_minmax(0,1fr)] items-center gap-[11px] rounded-[10px] border p-[9px] text-left ${
                        on ? "border-tan bg-crust-soft" : "border-transparent hover:bg-hover"
                      }`}
                    >
                      <ProductIcon productId={p.id} size={36} />
                      <span className="min-w-0">
                        <span className="flex items-center justify-between gap-2 font-semibold">
                          <span className="min-w-0 truncate">
                            {p.name}
                            <span className="block text-xs font-normal text-muted">{t(`cat.${catOf(p)}` as "cat.rice")}</span>
                          </span>
                          <MarginPill value={c.marginPct} target={target} />
                        </span>
                        <span className="mt-1.5 block">
                          <CostBar
                            price={c.sellingPrice}
                            cost={c.hasRecipe ? c.costPerItem : null}
                            target={target}
                            name={p.name}
                            height="h-[7px]"
                            delay={idx * 40}
                          />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Right: the selected product */}
          {selected && sc ? (
            <section id="product-detail" className="card p-5 max-[760px]:p-[15px]" aria-labelledby="detail-name">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 id="detail-name" className="font-display text-[22px] font-bold leading-tight">
                    {selected.name}
                  </h2>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-muted">
                    <span>{t(`cat.${catOf(selected)}` as "cat.rice")}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t("mc.sells", { price: rm(selected.sellingPrice), n: selected.batchYield })}</span>
                    <PriorityPill priority={priorityOf(sc, target, warn)} target={target} warn={warn} />
                  </p>
                  {franchise && selected.hqRecommendedPrice !== undefined && selected.hqRecommendedPrice > 0 && (
                    <p className="mt-1 text-xs text-muted">
                      {t("pc.hqLine", { sell: rm(selected.sellingPrice), rrp: rm(selected.hqRecommendedPrice) })}
                      {selected.sellingPrice !== selected.hqRecommendedPrice &&
                        ` (${signedPctText(selected.sellingPrice, selected.hqRecommendedPrice, t)})`}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-sm" onClick={() => setEditing(selected)}>
                    {t("common.edit")}
                  </button>
                  <button type="button" className="btn btn-sm text-loss" onClick={() => deleteProduct(selected)}>
                    {t("common.delete")}
                  </button>
                </div>
              </div>

              <h3 className="mt-5 text-[13px] font-semibold text-muted">{t("mc.ingredients")}</h3>
              <div className="mt-1 overflow-x-auto max-[760px]:overflow-visible">
                <table className="ledger rt">
                  <thead>
                    <tr>
                      <th scope="col">{t("mc.colIng")}</th>
                      <th scope="col">{t("mc.colUsed")}</th>
                      <th scope="col" className="num">{t("mc.colBatch")}</th>
                      <th scope="col" className="num">{t("mc.colItem")}</th>
                      <th scope="col" className="num">{t("mc.colShare")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sc.lines.length === 0 && (
                      <tr>
                        <Td label="" className="text-muted">{t("cb.noRecipe")}</Td>
                      </tr>
                    )}
                    {sc.lines.map((l, i) => (
                      <tr key={i}>
                        <Td label="" className="first font-medium">
                          {l.error?.code === "deleted" ? t("line.deleted") : l.ingredientName}
                          {l.isPackaging && <span className="ml-1.5 text-muted">{t("cb.packagingParen")}</span>}
                        </Td>
                        <Td label={t("mc.colUsed")}>
                          {l.quantity} {l.unit}
                        </Td>
                        <Td label={t("mc.colBatch")} className="num">
                          {l.cost === null ? (
                            <span className="pill pill-bad">{l.error && lineErrorText(l.error, t)}</span>
                          ) : (
                            rm(l.cost)
                          )}
                        </Td>
                        <Td label={t("mc.colItem")} className="num">{l.cost === null ? "—" : rm(l.cost / sc.batchYield)}</Td>
                        <Td label={t("mc.colShare")} className="num">
                          {l.cost === null || sc.batchCost <= 0 ? "—" : `${((l.cost / sc.batchCost) * 100).toFixed(1)}%`}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3">
                <button type="button" className="btn btn-sm" onClick={() => setEditing(selected)}>
                  {t("pe.addLine")}
                </button>
              </div>

              <h3 className="mt-6 text-[17px] font-semibold text-ink">{t("mc.breakdown")}</h3>
              {!sc.hasRecipe ? (
                <p className="notice notice-err mt-2">{t("cb.noRecipe")}</p>
              ) : !sc.complete ? (
                <p className="notice notice-err mt-2">{t("mc.msgInvalid")}</p>
              ) : sc.marginPct === null ? (
                <p className="notice notice-err mt-2">{t("mc.msgZeroPrice")}</p>
              ) : null}
              {sc.hasRecipe && (
                <div className="mt-3">
                  <CostBreakdown c={sc} table={false} />
                </div>
              )}

              <div className="mt-4 grid grid-cols-3 gap-3 max-[760px]:grid-cols-1">
                {(
                  [
                    [t("mc.totalCost"), sc.hasRecipe && sc.complete ? rm(sc.costPerItem) : "—"],
                    [t("mc.grossProfit"), sc.hasRecipe && sc.complete ? rm(sc.grossProfit) : "—"],
                    [t("mc.grossMargin"), sc.hasRecipe && sc.complete ? pct(sc.marginPct) : "—"],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-cream px-3.5 py-3">
                    <p className="text-[13px] text-muted">{label}</p>
                    <p className="text-xl font-semibold [overflow-wrap:anywhere]">{value}</p>
                  </div>
                ))}
              </div>

              {sc.hasRecipe && sc.complete && sc.marginPct !== null && (
                (() => {
                  const below = sc.marginPct < target;
                  const sug = priceForTargetMargin(sc.costPerItem, pTarget, step);
                  const sp = sug === null ? sc.sellingPrice : Math.max(sc.sellingPrice, sug);
                  return (
                    <p className={`mt-3.5 rounded-r-lg border-l-4 bg-cream px-3.5 py-2.5 text-[14.5px] ${below ? "border-l-loss" : "border-l-gain"}`}>
                      {below
                        ? t("mc.sugBelow", { target: pTarget, price: rm(sp), diff: rm(sp - sc.sellingPrice) }) + (cushion ? ` ${t("mc.cushionNote")}` : "")
                        : t("mc.sugOk", { target, price: rm(sc.sellingPrice) })}
                    </p>
                  );
                })()
              )}

              {selected.weeklySales !== undefined && sc.hasRecipe && sc.complete && (
                <p className="mt-3 text-sm">
                  {t("wk.monthlyLine", {
                    amount: rm0(monthlyGross(sc.grossProfit, selected.weeklySales)),
                    n: selected.weeklySales,
                  })}
                </p>
              )}
            </section>
          ) : (
            <div className="card p-7 text-center text-muted">{t("mc.noMatch")}</div>
          )}
        </div>
      )}

      {/* Ingredient prices (our market price column, HQ supply price and units) */}
      <section className="card p-5 max-[760px]:p-[15px]" aria-labelledby="ing-heading">
        <h2 id="ing-heading" className="text-[17px] font-semibold">{t("mc.ingPrices")}</h2>
        <p className="mb-3 mt-1 text-[13.5px] text-muted">{t("mc.ingPricesSub")}</p>
        <IngredientsPanel
          ingredients={state.ingredients}
          franchise={franchise}
          markets={markets}
          usage={usage}
          onSave={(i) => {
            // Edit form and "Use market price": say what the new price does to margins.
            const change = priceChangeFor(state, i);
            saveIngredient(i);
            if (change && notifyOn(state, "ingCost")) setPriceChange(change);
          }}
          onDelete={async (id) => {
            const ing = state.ingredients.find((i) => i.id === id);
            const ok = await ask({
              title: t("ing.delTitle", { name: ing?.name ?? t("ing.delThis") }),
              body: t("ing.delBody"),
              confirmLabel: t("common.delete"),
              cancelLabel: t("common.cancel"),
              tone: "danger",
            });
            if (ok) update((s) => ({ ...s, ingredients: s.ingredients.filter((i) => i.id !== id) }));
          }}
        />
      </section>

      <footer className="flex flex-col gap-1 border-t border-line pt-4 text-xs text-muted">
        <p>{t("pc.savedHere")}</p>
        <p>
          {t("pc.marketPrices", { source: markets.length > 0 ? marketSource : t("pc.notAvailable") })} ·{" "}
          <Link href="/market-prices" className="text-action text-xs">
            {t("pc.seeAll")}
          </Link>
        </p>
      </footer>

      {adding && (
        <Modal labelledBy="product-dialog-title" wide onClose={() => setAdding(false)}>
          <MenuImport
            ingredients={costIngredients}
            markets={markets}
            marketSource={marketSource}
            target={target}
            onManual={() => {
              setAdding(false);
              setEditing(null);
            }}
            onAdd={importMenu}
            onCancel={() => setAdding(false)}
          />
        </Modal>
      )}
      {editing !== undefined && (
        <Modal
          labelledBy="product-dialog-title"
          wide
          onClose={() => closeEditor(!!loadDraft())}
        >
          <ProductEditor
            key={editing?.id ?? "new"}
            product={editing}
            ingredients={costIngredients}
            franchise={franchise}
            target={target}
            onSave={saveProduct}
            onCancel={closeEditor}
            onDiscard={discardDraft}
            onCreateIngredient={(i) => saveIngredient(i)}
          />
        </Modal>
      )}
      {dialog}
    </div>
  );
}
