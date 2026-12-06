"use client";

import { useId, useState, type ReactNode } from "react";
import {
  marginPct,
  monthlyGross,
  priceForTargetMargin,
  pricingOptionsFor,
  type Priority,
  type ProductCosting,
} from "@/lib/costing/calc";
import type { AnalyzedProduct } from "@/lib/costing/analysis";
import { useI18n } from "@/lib/i18n/I18nProvider";
import PriorityPill from "../ui/PriorityPill";
import ProductIcon from "../ui/ProductIcon";
import { pct, rm, round2, signedRm0 } from "./format";

/** Share of the cut applied in the "price + saving" column. */
const SAVING_PCT = 10;

type Money = { price: number; cost: number; profit: number; margin: number | null };

/** Everything a product card shows as numbers. All of it is plain arithmetic
 *  on the saved costing (calc.ts); the AI only adds words around it. */
function numbersFor(c: ProductCosting, target: number, step: number, priceTarget: number) {
  const cur: Money = { price: c.sellingPrice, cost: c.costPerItem, profit: c.grossProfit, margin: c.marginPct };
  const below = c.marginPct !== null && c.marginPct < target;
  // Ingredients (packaging left out) by cost per item, biggest first.
  const parts = c.lines
    .filter((l) => !l.isPackaging && l.cost !== null && (l.cost as number) > 0)
    .map((l) => ({ name: l.ingredientName, perItem: (l.cost as number) / c.batchYield }))
    .sort((a, b) => b.perItem - a.perItem);
  const top = parts[0] ?? null;
  const saving = top ? (top.perItem * SAVING_PCT) / 100 : 0;
  const reach = (cost: number) => {
    const p = priceForTargetMargin(cost, priceTarget, step);
    return below && p !== null ? Math.max(c.sellingPrice, p) : c.sellingPrice;
  };
  const money = (price: number, cost: number): Money => ({
    price,
    cost,
    profit: price - cost,
    margin: marginPct(price, round2(cost)),
  });
  // Rounded to the sen, exactly as shown and as "Apply" saves it.
  const sp = round2(reach(c.costPerItem));
  const sp2 = round2(reach(c.costPerItem - saving));
  return {
    below,
    top,
    topShare: top && c.batchCost > 0 ? ((top.perItem * c.batchYield) / c.batchCost) * 100 : 0,
    saving,
    sp,
    rise: sp - c.sellingPrice,
    risePct: c.sellingPrice > 0 ? (sp / c.sellingPrice - 1) * 100 : 0,
    cur,
    cmpPrice: money(sp, c.costPerItem),
    both: money(sp2, c.costPerItem - saving),
  };
}

const f1 = (n: number) => n.toFixed(1);
/** Bars run from 0% to 100% margin; values outside are pinned to the ends. */
const clampPct = (n: number) => Math.max(0, Math.min(100, n));

/** One of the three headline numbers (current / target / potential). */
function SummaryTile({ label, value, status, tone }: { label: string; value: string; status: string; tone: string }) {
  return (
    <div className={`rounded-lg px-3.5 py-3 ${tone}`}>
      <dt className="text-[12.5px] font-medium text-muted">{label}</dt>
      <dd className="mt-0.5">
        <span className="block font-display text-[1.6rem] font-bold leading-tight">{value}</span>
        <span className="mt-0.5 block text-[12.5px] font-semibold">{status}</span>
      </dd>
    </div>
  );
}

/** A numbered recommendation: short title, one or two bullets, optional saving. */
function ActionCard({
  n,
  title,
  bullets,
  saving,
  extra,
}: {
  n: number;
  title: string;
  bullets: ReactNode[];
  saving?: { label: string; value: string; note?: string } | null;
  extra?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3.5">
      <div className="flex items-start gap-2.5">
        <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-crust text-[12.5px] font-bold text-on-crust">
          {n}
        </span>
        <h4 className="text-[14.5px] font-semibold leading-snug">{title}</h4>
      </div>
      <ul className="ml-[2.1rem] flex list-disc flex-col gap-1 text-[13.5px] leading-snug text-ink">
        {bullets.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
      {saving && (
        <p className="mt-auto rounded-md bg-gain-soft px-2.5 py-1.5 text-[13px] text-gain-strong">
          <span className="font-semibold">{saving.label}:</span> {saving.value}
          {saving.note && <span className="block text-xs font-normal">{saving.note}</span>}
        </p>
      )}
      {extra}
    </li>
  );
}

/** Current vs projected margin bar with a marker at the target. */
function MarginBar({ label, value, target, tone }: { label: string; value: number; target: number; tone: string }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2.5 text-[13px]">
      <span className="text-muted">{label}</span>
      <span className="relative h-3 rounded-full bg-line" aria-hidden="true">
        <span className={`absolute inset-y-0 left-0 rounded-full ${tone}`} style={{ width: `${clampPct(value)}%` }} />
        <span className="absolute -inset-y-1 w-0.5 rounded bg-ink" style={{ left: `calc(${clampPct(target)}% - 1px)` }} />
      </span>
      <span className="text-right font-semibold tabular-nums">{f1(value)}%</span>
    </div>
  );
}

export default function AdviceCard({
  c,
  priority,
  target,
  warn,
  step,
  pricingTargetPct,
  category,
  weekly,
  ai,
  aiShown,
  loading,
  stale,
  collapsible,
  belowCount,
  hqPriced,
  onApply,
}: {
  c: ProductCosting;
  priority: Priority | null;
  /** Healthy margin target (Settings). */
  target: number;
  warn: number;
  step: number;
  /** Target used for suggested prices (pricing strategy, Settings). */
  pricingTargetPct: number;
  category: string;
  /** Owner's own sold-per-week estimate, if any. */
  weekly: number | undefined;
  ai: AnalyzedProduct | undefined;
  /** True when AI advice for this product is on screen. */
  aiShown: boolean;
  loading: boolean;
  stale: boolean;
  /** Phone layout: only a short summary is shown until the card is tapped. */
  collapsible: boolean;
  /** Products below the target, for the "run the AI" note. */
  belowCount: number;
  /** Franchise product with an HQ recommended price: HQ sets the price, so no one-tap price change. */
  hqPriced: boolean;
  onApply: (price: number) => void;
}) {
  const { t } = useI18n();
  const detailsId = useId();
  const [open, setOpen] = useState(false);
  const expanded = !collapsible || open;
  const n = numbersFor(c, target, step, pricingTargetPct);
  const margin = c.marginPct as number;
  const gap = target - margin;
  // Cut of the biggest ingredient needed to reach the target at today's
  // price (the same cost option the AI route uses).
  const costOpt = n.below ? pricingOptionsFor(c, target, step)?.cost ?? null : null;
  // What "Apply" actually delivers (price only), so the promise matches the result.
  const potential = n.cmpPrice.margin;
  const potentialOk = potential !== null && potential >= target;
  const improvement = potential === null ? 0 : potential - margin;
  const bigRise = n.rise > 0 && n.risePct > 15;
  const ingredient = n.top?.name ?? "";

  const problems: ReactNode[] = [];
  if (n.top) problems.push(t("adv.pTop", { ingredient, share: n.topShare.toFixed(0), cost: rm(n.top.perItem) }));
  problems.push(
    n.below
      ? t("adv.pBelow", { gap: f1(gap), target })
      : t("adv.pAbove", { gap: f1(-gap), target }),
  );
  if (bigRise) problems.push(t("adv.pBigRise", { pct: n.risePct.toFixed(0) }));

  const nextStep = aiShown && ai?.advice
    ? ai.advice
    : !n.top
      ? t("adv.nextPlain")
      : !n.below
        ? t("adv.nextGood", { ingredient })
        : bigRise
          ? t("adv.nextBig", { pct: n.risePct.toFixed(0), ingredient })
          : priority === "medium"
            ? t("adv.nextMed", { diff: rm(n.rise), ingredient })
            : t("adv.nextHigh", { price: rm(n.sp), ingredient });

  return (
    <article className={`card p-5 max-[760px]:p-[15px] ${stale ? "opacity-70" : ""}`} aria-labelledby={`adv-${c.productId}`}>
      {/* A. Header. On phones it is a button that opens the rest of the card. */}
      {collapsible ? (
        <h3 id={`adv-${c.productId}`}>
          <button
            type="button"
            className="flex w-full items-start gap-3 rounded-md text-left"
            aria-expanded={open}
            aria-controls={open ? `${detailsId}-body` : undefined}
            onClick={() => setOpen((v) => !v)}
          >
            <ProductIcon productId={c.productId} size={44} />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="text-[16px] font-semibold leading-tight">{c.name}</span>
                <PriorityPill priority={priority} target={target} warn={warn} />
              </span>
              <span className="flex flex-wrap gap-x-3 text-[13px] text-muted">
                <span>
                  {t("adv.rowMargin")}{" "}
                  <b className={n.below ? "text-loss" : "text-gain-strong"}>{pct(margin)}</b>
                </span>
                <span>
                  {n.rise > 0 ? t("adv.suggest") : t("adv.keepPrice")} <b className="text-ink">{rm(n.sp)}</b>
                </span>
              </span>
            </span>
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" className={`mt-1 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </button>
        </h3>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="flex items-center gap-3">
          <ProductIcon productId={c.productId} size={44} />
          <span>
            <h3 id={`adv-${c.productId}`} className="text-[17px] font-semibold leading-tight">
              {c.name}
            </h3>
            <span className="block text-[12.5px] text-muted">
              {t(`cat.${category}` as "cat.rice")} · {t("ai.price")} {rm(c.sellingPrice)}
            </span>
          </span>
        </span>
        <PriorityPill priority={priority} target={target} warn={warn} />
      </div>
      )}

      {expanded && (
      <div id={`${detailsId}-body`}>
      {collapsible && (
        <p className="mt-3 border-t border-line pt-3 text-[12.5px] text-muted">
          {t(`cat.${category}` as "cat.rice")} · {t("ai.price")} {rm(c.sellingPrice)}
        </p>
      )}
      {/* B. Current / target / potential */}
      <dl className="mt-4 grid grid-cols-3 gap-2.5 max-[560px]:grid-cols-1">
        <SummaryTile
          label={t("adv.curMargin")}
          value={pct(margin)}
          status={n.below ? t("adv.stBelow", { gap: f1(gap) }) : t("adv.stMeets")}
          tone={n.below ? "bg-loss-soft [&_dd]:text-loss" : "bg-gain-soft [&_dd]:text-gain-strong"}
        />
        <SummaryTile label={t("adv.targetMargin")} value={`${target}%`} status={t("adv.stTarget")} tone="bg-cream" />
        <SummaryTile
          label={t("adv.potMargin")}
          value={pct(potential)}
          status={potentialOk ? t("adv.stReach") : t("adv.stShort", { gap: f1(target - (potential ?? 0)) })}
          tone={potentialOk ? "bg-gain-soft [&_dd]:text-gain-strong" : "bg-butter-soft [&_dd]:text-amber-ink"}
        />
      </dl>

      <div className="mt-4 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-5 max-[900px]:grid-cols-1">
        {/* C. Problem */}
        <section aria-labelledby={`${detailsId}-p`}>
          <h4 id={`${detailsId}-p`} className="text-[14.5px] font-semibold">
            {n.below ? t("adv.problem") : t("adv.status")}
          </h4>
          <ul className="ml-5 mt-1.5 flex list-disc flex-col gap-1 text-[14px] leading-snug">
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          {aiShown && ai && ai.reasons.length > 0 ? (
            <div className="mt-2.5 rounded-md bg-cream px-3 py-2 text-[13.5px]">
              <p className="text-xs font-semibold text-muted">{t("adv.aiTag")}</p>
              <ul className="ml-5 mt-0.5 list-disc leading-snug">
                {ai.reasons.map((r, j) => (
                  <li key={j}>{r}</li>
                ))}
              </ul>
              <p role="note" className="mt-1 text-xs text-muted">{t("ai.disclaimerShort")}</p>
            </div>
          ) : (
            priority !== "good" && !loading && <p className="mt-2 text-xs text-muted">{t("adv.aiPending", { n: belowCount })}</p>
          )}
        </section>

        {/* E. Expected improvement */}
        <section aria-labelledby={`${detailsId}-e`} className="rounded-lg bg-cream p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 id={`${detailsId}-e`} className="text-[14.5px] font-semibold">
              {t("adv.expected")}
            </h4>
            <span className={`text-[15px] font-bold ${improvement > 0.05 ? "text-gain-strong" : "text-muted"}`}>
              {improvement > 0.05 ? t("adv.impPts", { pts: f1(improvement) }) : t("adv.impNone")}
            </span>
          </div>
          <div
            className="mt-2.5 flex flex-col gap-2"
            role="img"
            aria-label={t("adv.barsAria", { from: f1(margin), to: potential === null ? "—" : f1(potential), target })}
          >
            <MarginBar label={t("adv.barNow")} value={margin} target={target} tone={n.below ? "bg-loss" : "bg-gain"} />
            {potential !== null && (
              <MarginBar label={t("adv.barProj")} value={potential} target={target} tone={potentialOk ? "bg-gain" : "bg-butter"} />
            )}
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block h-3 w-0.5 rounded bg-ink" />
              {t("adv.barTarget", { target })}
            </span>
            {n.top && <span>{t(n.below ? "adv.projBasis" : "adv.projBasisGood", { ingredient })}</span>}
          </p>
        </section>
      </div>

      {/* D. Recommended actions */}
      <section className="mt-4" aria-labelledby={`${detailsId}-a`}>
        <h4 id={`${detailsId}-a`} className="text-[14.5px] font-semibold">
          {t("adv.actions")}
        </h4>
        <ol className="mt-2 grid grid-cols-3 gap-2.5 max-[900px]:grid-cols-1">
          <ActionCard
            n={1}
            title={t("adv.a1Title")}
            bullets={
              n.top
                ? [t("adv.a1b1", { ingredient, cost: rm(n.top.perItem) }), t("adv.a1b2")]
                : [t("adv.noSaving")]
            }
            saving={
              n.top
                ? {
                    label: t("adv.saveLabel"),
                    value: t("adv.perServing", { amount: rm(n.saving) }),
                    note: t("adv.a1Cond", { p: SAVING_PCT }),
                  }
                : null
            }
          />
          <ActionCard
            n={2}
            title={t("adv.a2Title")}
            bullets={[
              costOpt
                ? costOpt.reasonable
                  ? t("adv.a2Cut", { pct: costOpt.cutPct, ingredient: costOpt.ingredient, target })
                  : costOpt.possible
                    ? t("adv.a2TooMuch", { pct: costOpt.cutPct, ingredient: costOpt.ingredient })
                    : t("adv.a2NotPossible", { ingredient: costOpt.ingredient })
                : t("adv.a2Keep"),
              t("adv.a2Weigh"),
            ]}
            saving={
              // Only a realistic cut (calc.ts REASONABLE_CUT_PCT) is shown as a saving.
              costOpt && costOpt.reasonable && costOpt.savingPerItem > 0
                ? {
                    label: t("adv.saveLabel"),
                    value: t("adv.perServing", { amount: rm(costOpt.savingPerItem) }),
                    note: t("adv.a2Cond", { pct: costOpt.cutPct }),
                  }
                : null
            }
          />
          <ActionCard
            n={3}
            title={t("adv.a3Title")}
            bullets={
              n.rise > 0
                ? [
                    t("adv.a3Up", { from: rm(c.sellingPrice), to: rm(n.sp), pct: n.risePct.toFixed(0) }),
                    ...(bigRise ? [<span key="l" className="text-loss">{t("ai.large")}</span>] : []),
                  ]
                : [t("adv.priceKeep", { price: rm(c.sellingPrice) })]
            }
            saving={
              n.rise > 0
                ? {
                    label: t("adv.a3Gain"),
                    value: t("adv.perServing", { amount: rm(n.rise) }),
                    note: weekly !== undefined ? t("wk.effect", { delta: signedRm0(monthlyGross(n.rise, weekly)), n: weekly }) : undefined,
                  }
                : null
            }
            extra={
              n.rise > 0 && hqPriced ? (
                <p className="text-xs font-medium text-amber-ink">{t("adv.hqPriceNote")}</p>
              ) : n.rise > 0 && (
                <button
                  type="button"
                  onClick={() => onApply(n.sp)}
                  className="btn btn-sm self-start"
                  aria-label={`${t("ai.apply")} ${rm(n.sp)}`}
                >
                  {t("ai.apply")} {rm(n.sp)}
                </button>
              )
            }
          />
        </ol>
      </section>

      {/* F. Detailed breakdown (hidden by default) */}
      <details className="group mt-4 rounded-lg border border-line">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[14px] font-semibold text-link [&::-webkit-details-marker]:hidden">
          {t("adv.details")}
          <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" className="transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </summary>
        <div className="border-t border-line px-3.5 pb-3.5 pt-2">
          <div className="overflow-x-auto">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">{t("adv.compare")}</span>
                  </th>
                  <th scope="col" className="num">{t("adv.cur")}</th>
                  <th scope="col" className="num">{t("adv.cmpPrice")}</th>
                  <th scope="col" className="num">{t("adv.cmpBoth")}</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["adv.rowPrice", "price", rm],
                    ["adv.rowCost", "cost", rm],
                    ["adv.rowProfit", "profit", rm],
                    ["adv.rowMargin", "margin", (v: number | null) => pct(v)],
                  ] as const
                ).map(([label, key, fmt]) => {
                  const hl = key === "margin";
                  const cell = (m: Money) => (fmt as (v: never) => string)(m[key] as never);
                  return (
                    <tr key={key}>
                      <th scope="row" className="!border-b-line !p-2 text-left text-sm font-normal text-muted">{t(label)}</th>
                      <td className="num !p-2 text-sm">{cell(n.cur)}</td>
                      <td className={`num !p-2 text-sm ${hl ? "bg-gain-soft font-semibold" : ""}`}>{cell(n.cmpPrice)}</td>
                      <td className={`num !p-2 text-sm ${hl ? "bg-gain-soft font-semibold" : ""}`}>{cell(n.both)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {n.top && (
            <p className="mt-2 text-xs text-muted">
              {t("adv.cmpBothNote", { ingredient, p: SAVING_PCT, amount: rm(n.saving) })}
              {weekly !== undefined && ` ${t("wk.effect", { delta: signedRm0(monthlyGross(n.saving, weekly)), n: weekly })}`}
            </p>
          )}
        </div>
      </details>

      {/* G. Next step */}
      <p className="mt-4 rounded-lg bg-crust-soft px-3.5 py-2.5 text-[14.5px]">
        <b className="text-accent">{t("adv.next")}:</b> {nextStep}
        {aiShown && ai?.advice && <span role="note" className="mt-1 block text-xs text-muted">{t("ai.disclaimerShort")}</span>}
      </p>
      </div>
      )}
    </article>
  );
}
