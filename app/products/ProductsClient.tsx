"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useState, type ReactNode } from "react";
import {
  applyPriceChange,
  applySellingPrice,
  costAll,
  effectiveIngredients,
  isFranchise,
  isOutlier,
  marginSummary,
  marginTarget,
  monthlyGross,
  priorityOf,
} from "@/lib/costing/calc";
import { warnPoints } from "@/lib/costing/settings";
import { newId, useCostingState } from "@/lib/costing/store";
import type { Ingredient, MarketRef, Product } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { HqNote } from "../ui/BusinessType";
import { useConfirm } from "../ui/ConfirmDialog";
import { useDataActions } from "../ui/useDataActions";
import CostBar, { CostBarLegend } from "../ui/CostBar";
import Kpi from "../ui/Kpi";
import MarginPill from "../ui/MarginPill";
import PriorityPill from "../ui/PriorityPill";
import ProductIcon from "../ui/ProductIcon";
import AiAdvisor from "./AiAdvisor";
import CostBreakdown from "./CostBreakdown";
import IngredientsPanel, { Badge } from "./IngredientsPanel";
import PriceChangeAlert, { priceChangeFor, type PriceChange } from "./PriceChangeAlert";
import ProductEditor from "./ProductEditor";
import { loadDraft } from "./productDraft";
import WhatIfPanel from "./WhatIfPanel";
import { pct, profitText, rm, rm0, rmOrLoss, signedPctText } from "./format";

type Tab = "products" | "ingredients" | "whatif" | "ai";
const TABS: { id: Tab; label: MessageKey }[] = [
  { id: "products", label: "pc.tabProducts" },
  { id: "ingredients", label: "pc.tabIngredients" },
  { id: "whatif", label: "pc.tabWhatif" },
  { id: "ai", label: "pc.tabAi" },
];

/** `/products?tab=ai` opens that tab (sidebar links and the homepage
 *  shortcut use it). No tab in the URL means the Products tab. */
function tabFromParam(t: string | null): Tab {
  return TABS.some((x) => x.id === t) ? (t as Tab) : "products";
}

/** Keep the address bar's ?tab= in step with the open tab, so the sidebar
 *  highlights the right item and a reload or shared link opens the same tab. */
function writeTabToUrl(tab: Tab) {
  const url = new URL(window.location.href);
  if (tab === "products") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  window.history.replaceState(null, "", url);
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`}
    >
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ProductsClient({
  markets,
  marketSource,
}: {
  markets: MarketRef[];
  marketSource: string;
}) {
  const { t } = useI18n();
  const { state, update } = useCostingState();
  // The URL is the source of truth when it changes (sidebar links); clicking a
  // tab updates both. Compared during render, the way React advises, so there
  // is no extra effect pass.
  const urlTab = tabFromParam(useSearchParams().get("tab"));
  const [tab, setTabState] = useState<Tab>(urlTab);
  const [seenUrlTab, setSeenUrlTab] = useState<Tab>(urlTab);
  if (seenUrlTab !== urlTab) {
    setSeenUrlTab(urlTab);
    setTabState(urlTab);
  }
  const setTab = (next: Tab) => {
    setTabState(next);
    setSeenUrlTab(next);
    writeTabToUrl(next);
  };
  // Product id being edited: undefined = form closed, null = new product.
  // Reopens by itself when unsaved changes were left (see productDraft.ts).
  const [editingId, setEditingId] = useState<string | null | undefined>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("add") === "1" ? null : loadDraft()?.productId,
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"margin" | "added">("margin");
  // Last ingredient price change and its effect on margins (until dismissed).
  const [priceChange, setPriceChange] = useState<PriceChange | null>(null);
  const { ask, dialog } = useConfirm();
  // Bumped by "Reset all data" so the advice tab drops its on-screen result.
  const [adviceKey, setAdviceKey] = useState(0);

  const { resetAll: doReset, loadSample } = useDataActions(ask);

  if (!state) {
    return (
      <Shell>
        <p className="text-sm text-muted">{t("common.loading")}</p>
      </Shell>
    );
  }

  const costings = costAll(state);
  const costingById = new Map(costings.map((c) => [c.productId, c]));
  // A product that was deleted while its edit was pending closes the form.
  const editing: Product | null | undefined =
    editingId === undefined ? undefined : editingId === null ? null : state.products.find((p) => p.id === editingId);
  const setEditing = (p: Product | null | undefined) => setEditingId(p === undefined ? undefined : p === null ? null : p.id);
  const afterData = () => {
    setEditing(undefined);
    setExpanded(null);
    setAdviceKey((k) => k + 1);
  };
  const resetAll = () => doReset(afterData);
  const resetDemo = (kind: "bakery" | "franchise") => loadSample(kind, afterData);

  // Lowest margin first; products without a margin (no recipe or price) on top,
  // since they need attention. "Order added" keeps the saved order.
  const shownProducts =
    sortBy === "added"
      ? state.products
      : [...state.products].sort((a, b) => {
          const ma = costingById.get(a.id)?.marginPct ?? -Infinity;
          const mb = costingById.get(b.id)?.marginPct ?? -Infinity;
          return ma - mb;
        });
  const usage = new Map<string, string[]>();
  for (const p of state.products) {
    for (const l of p.recipe) {
      const names = usage.get(l.ingredientId) ?? [];
      if (!names.includes(p.name)) usage.set(l.ingredientId, [...names, p.name]);
    }
  }
  const hasData = state.products.length > 0 || state.ingredients.length > 0;
  const target = marginTarget(state);
  const warn = warnPoints(state);
  const franchise = isFranchise(state);
  // Prices used for costing (HQ's supply price where it applies).
  const costIngredients = effectiveIngredients(state);
  // Outliers (probable typing mistakes) are listed under "Check these products" instead.
  const lowCount = costings.filter((c) => c.lowMargin && !isOutlier(c)).length;
  // Average counts fully costed products only.
  const { average: avgMargin, notCounted, outliers } = marginSummary(costings);

  function saveProduct(p: Omit<Product, "id"> & { id?: string }) {
    update((s) => ({
      ...s,
      products: p.id
        ? s.products.map((x) => (x.id === p.id ? { ...p, id: x.id, demo: undefined } : x))
        : [...s.products, { ...p, id: newId("prd") }],
    }));
    setEditing(undefined);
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

  return (
    <Shell
      action={
        <button type="button" onClick={() => resetDemo(franchise ? "franchise" : "bakery")} className="btn">
          {t("pc.loadSample")}
        </button>
      }
    >
      {franchise && (
        <div className="mb-6">
          <HqNote />
        </div>
      )}

      <dl className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi accent="brown" label={t("pc.kpiProducts")} value={String(state.products.length)} />
        <Kpi
          accent="green"
          label={t("pc.kpiAvg")}
          value={pct(avgMargin)}
          note={
            notCounted > 0 || outliers.length > 0 ? (
              <>
                {notCounted > 0 && t(notCounted === 1 ? "pc.notCounted.one" : "pc.notCounted.other", { n: notCounted })}
                {notCounted > 0 && outliers.length > 0 && <br />}
                {outliers.length > 0 && (
                  <span className="text-loss">{t("pc.checkThese", { names: outliers.map((o) => o.name).join(", ") })}</span>
                )}
              </>
            ) : undefined
          }
        />
        <Kpi
          accent="rise"
          label={t("pc.kpiBelow", { target })}
          value={String(lowCount)}
          tone={lowCount > 0 ? "loss" : undefined}
        />
      </dl>

      {/* Tabs */}
      {/* Phones: 2 × 2 grid so every tab is visible; wider screens: one row. */}
      <div
        className="mb-6 grid grid-cols-2 gap-1 border-b border-line sm:flex sm:overflow-x-auto"
        role="tablist"
        aria-label={t("pc.sections")}
      >
        {TABS.map((tb) => (
          <button
            key={tb.id}
            type="button"
            role="tab"
            id={`tab-${tb.id}`}
            aria-selected={tab === tb.id}
            aria-controls={`panel-${tb.id}`}
            onClick={() => setTab(tb.id)}
            className={`-mb-px rounded-t-md border-b-2 px-2 py-2.5 text-center text-sm font-medium transition-colors sm:whitespace-nowrap sm:px-3.5 ${
              tab === tb.id ? "border-crust text-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t(tb.label)}
          </button>
        ))}
      </div>

      {priceChange && (
        <PriceChangeAlert
          change={priceChange}
          onDismiss={() => setPriceChange(null)}
          onAdvice={() => setTab("ai")}
        />
      )}

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "products" && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted">
                  {t("pc.explain")}
                </p>
                <CostBarLegend target={target} />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <p className="pb-2 text-sm text-muted">
                  {t("pc.targetLine", { target })} ·{" "}
                  <Link href="/settings" className="text-action">
                    {t("pc.changeInSettings")}
                  </Link>
                </p>
                <button type="button" onClick={() => setEditing(null)} className="btn btn-primary">
                  {t("pc.addProduct")}
                </button>
              </div>
            </div>

            {editing !== undefined && (
              <ProductEditor
                key={editing?.id ?? "new"}
                product={editing}
                ingredients={costIngredients}
                franchise={franchise}
                target={target}
                onSave={saveProduct}
                onCancel={() => setEditing(undefined)}
                onCreateIngredient={(i) => saveIngredient(i)}
              />
            )}

            {state.products.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span id="sort-label" className="text-muted">{t("pc.sort")}</span>
                <div className="inline-flex overflow-hidden rounded-md border border-line-strong" role="group" aria-labelledby="sort-label">
                  {(
                    [
                      ["margin", t("pc.sortMargin")],
                      ["added", t("pc.sortAdded")],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={sortBy === id}
                      onClick={() => setSortBy(id)}
                      className={`px-3 py-2.5 text-sm font-medium transition-colors sm:py-1.5 ${
                        sortBy === id ? "bg-crust text-on-crust" : "bg-surface text-ink hover:bg-hover"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="card overflow-x-auto">
              <table className="ledger md:min-w-[720px]">
                <thead>
                  <tr>
                    <th scope="col">{t("pc.colProduct")}</th>
                    <th scope="col" className="num hidden md:table-cell">{t("pc.colSell")}</th>
                    <th scope="col" className="num hidden md:table-cell">{t("pc.colCost")}</th>
                    <th scope="col" className="num hidden md:table-cell">{t("pc.colProfit")}</th>
                    <th scope="col" className="num">{t("pc.colMargin")}</th>
                    <th scope="col">
                      <span className="sr-only">{t("pc.colActions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shownProducts.map((p, idx) => {
                    const c = costingById.get(p.id)!;
                    const open = expanded === p.id;
                    return (
                      <Fragment key={p.id}>
                        <tr className={open ? "bg-cream/70" : "hover:bg-hover/50"}>
                          <td className="md:w-[38%]">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <button
                                type="button"
                                onClick={() => setExpanded(open ? null : p.id)}
                                aria-expanded={open}
                                aria-controls={`breakdown-${p.id}`}
                                className="flex min-h-10 items-center gap-2 rounded text-left font-semibold hover:text-link md:min-h-0"
                              >
                                <Chevron open={open} />
                                <ProductIcon productId={p.id} size={28} />
                                {p.name}
                                <span className="sr-only">{open ? t("pc.srHide") : t("pc.srShow")}</span>
                              </button>
                              {!c.hasRecipe ? (
                                <Badge tone="red">{t("pc.noRecipe")}</Badge>
                              ) : (
                                !c.complete && <Badge tone="red">{t("pc.checkRecipe")}</Badge>
                              )}
                            </div>
                            <div className="mt-2 max-w-xs pl-[58px]">
                              <CostBar
                                price={c.sellingPrice}
                                cost={c.hasRecipe ? c.costPerItem : null}
                                target={target}
                                name={p.name}
                                height="h-2.5"
                                delay={idx * 60}
                              />
                            </div>
                            {/* Small screens: the three money columns fold in here. */}
                            <p className="mt-1.5 pl-[58px] text-xs text-muted md:hidden">
                              {t("pc.mobileLine", {
                                price: rm(p.sellingPrice),
                                cost: c.hasRecipe ? rm(c.costPerItem) : "—",
                                profit: c.hasRecipe ? profitText(c.grossProfit, t) : t("money.profitDash"),
                              })}
                            </p>
                            {franchise && p.hqRecommendedPrice !== undefined && p.hqRecommendedPrice > 0 && (
                              <p className="mt-1 pl-[58px] text-xs text-muted">
                                {t("pc.hqLine", { sell: rm(p.sellingPrice), rrp: rm(p.hqRecommendedPrice) })}
                                {p.sellingPrice !== p.hqRecommendedPrice && (
                                  <> ({signedPctText(p.sellingPrice, p.hqRecommendedPrice, t)})</>
                                )}
                              </p>
                            )}
                          </td>
                          <td className="num hidden md:table-cell">{rm(p.sellingPrice)}</td>
                          <td className="num hidden md:table-cell">{c.hasRecipe ? rm(c.costPerItem) : "—"}</td>
                          <td className={`num hidden md:table-cell ${c.hasRecipe && c.grossProfit < 0 ? "text-loss" : ""}`}>
                            {c.hasRecipe ? rmOrLoss(c.grossProfit, t) : "—"}
                          </td>
                          <td className="num">
                            <div className="flex flex-col items-end gap-1">
                              <MarginPill value={c.marginPct} target={target} />
                              <PriorityPill priority={priorityOf(c, target, warn)} target={target} warn={warn} />
                            </div>
                          </td>
                          <td className="num px-1 md:px-4">
                            {/* Phones: Edit above Delete, so the 40px targets fit. */}
                            <div className="flex flex-col items-end md:block">
                            <button type="button" onClick={() => setEditing(p)} className="text-action px-1.5">
                              {t("common.edit")}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await ask({
                                  title: t("pc.delTitle", { name: p.name }),
                                  body: t("pc.delBody"),
                                  confirmLabel: t("common.delete"),
                                  cancelLabel: t("common.cancel"),
                                  tone: "danger",
                                });
                                if (ok) update((s) => ({ ...s, products: s.products.filter((x) => x.id !== p.id) }));
                              }}
                              className="text-action px-1.5"
                            >
                              {t("common.delete")}
                            </button>
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr id={`breakdown-${p.id}`} className="bg-cream/70">
                            <td colSpan={6} className="px-3 pb-5 pt-1 sm:px-5">
                              {/* w-0 + min-w-full: fill the row but never widen the table.
                                  The bar's no-wrap labels would otherwise set its min width
                                  and push the page sideways on phones. */}
                              <div className="w-0 min-w-full rounded-lg border border-line bg-surface p-4 sm:p-5">
                                <h3 className="label mb-2">{t("pc.whereCost", { name: p.name })}</h3>
                                <CostBreakdown c={c} />
                                {p.weeklySales !== undefined && c.hasRecipe && c.complete && (
                                  <p className="mt-3 border-t border-line pt-3 text-sm">
                                    {t("wk.monthlyLine", {
                                      amount: rm0(monthlyGross(c.grossProfit, p.weeklySales)),
                                      n: p.weeklySales,
                                    })}
                                  </p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {state.products.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-muted">
                        {t("pc.noProducts")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "ingredients" && (
          <IngredientsPanel
            ingredients={state.ingredients}
            franchise={franchise}
            markets={markets}
            usage={usage}
            onSave={(i) => {
              // Edit form and "Use market price": say what the new price does to margins.
              const change = priceChangeFor(state, i);
              saveIngredient(i);
              if (change) setPriceChange(change);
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
        )}

        {tab === "whatif" && (
          <WhatIfPanel state={state} onApply={(id, change) => update((s) => applyPriceChange(s, id, change))} />
        )}

        {tab === "ai" && (
          <AiAdvisor
            key={adviceKey}
            state={state}
            costings={costings}
            markets={markets}
            target={target}
            onApplyPrice={(id, price) => update((s) => applySellingPrice(s, id, price))}
          />
        )}
      </div>

      <footer className="mt-12 flex flex-wrap items-start justify-between gap-4 border-t border-line pt-4 text-xs text-muted">
        <div className="flex flex-col gap-1">
          <p>{t("pc.savedHere")}</p>
          <p>
            {t("pc.marketPrices", { source: markets.length > 0 ? marketSource : t("pc.notAvailable") })} ·{" "}
            <Link href="/market-prices" className="text-action text-xs">
              {t("pc.seeAll")}
            </Link>
          </p>
          <p>
            <button type="button" onClick={() => resetDemo("bakery")} className="text-action text-xs">
              {t("pc.loadBakery")}
            </button>
          </p>
          <p>
            <button type="button" onClick={() => resetDemo("franchise")} className="text-action text-xs">
              {t("pc.loadFranchise")}
            </button>
          </p>
        </div>
        {hasData && (
          <button type="button" onClick={resetAll} className="btn btn-sm">
            {t("pc.reset")}
          </button>
        )}
      </footer>
      {dialog}
    </Shell>
  );
}

function Shell({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{t("pc.title")}</h1>
          <p className="mt-2 text-muted">{t("pc.sub")}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
