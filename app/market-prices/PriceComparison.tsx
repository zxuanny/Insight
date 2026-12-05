"use client";

import Link from "next/link";
import { isFranchise } from "@/lib/costing/calc";
import {
  MARKET_SAME_BAND_PCT,
  averagePct,
  compareIngredients,
  franchiseOrder,
  hasHqPrice,
  smeOrder,
  type ComparisonRow,
  type PriceDiff,
  type Verdict,
} from "@/lib/costing/marketCompare";
import { useCostingState } from "@/lib/costing/store";
import type { MarketRef } from "@/lib/costing/types";
import { useI18n, type Translate } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useConfirm } from "../ui/ConfirmDialog";
import Kpi from "../ui/Kpi";
import { useDataActions } from "../ui/useDataActions";
import { rm, round2 } from "../products/format";

const TONE: Record<Verdict, string> = {
  above: "bg-loss-soft text-loss",
  same: "bg-line text-muted",
  below: "bg-gain-soft text-gain-strong",
};

/** "+RM 1.70" / "−RM 0.20" / "RM 0.00". */
function signedRm(n: number): string {
  const r = round2(n);
  return r === 0 ? "RM 0.00" : `${r > 0 ? "+" : "−"}RM ${Math.abs(r).toFixed(2)}`;
}

/** "+12.4%" / "−3.0%". */
const signedPct = (n: number) => {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? "0.0%" : `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}%`;
};

/** Coloured chip: "▲ 19% above market". `who` picks the wording (own or HQ). */
function VerdictChip({ d, who }: { d: PriceDiff; who: "own" | "hq" }) {
  const { t } = useI18n();
  const n = Math.round(Math.abs(d.diffPct));
  const key: MessageKey =
    who === "hq"
      ? d.verdict === "above" ? "mpc.hqAbove" : d.verdict === "below" ? "mpc.hqBelow" : "mpc.hqSame"
      : d.verdict === "above" ? "mpc.above" : d.verdict === "below" ? "mpc.below" : "mpc.same";
  return (
    <span className={`chip inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium ${TONE[d.verdict]}`}>
      {d.verdict !== "same" && (
        <span aria-hidden="true" className="text-[0.65rem]">
          {d.verdict === "above" ? "▲" : "▼"}
        </span>
      )}
      {t(key, { n })}
    </span>
  );
}

/** "+RM 1.70 (+19.3%)", coloured like its verdict. */
function DiffText({ d }: { d: PriceDiff }) {
  return (
    <span className={d.verdict === "above" ? "text-loss" : d.verdict === "below" ? "text-gain" : "text-muted"}>
      <span className="font-semibold">{signedRm(d.diffRm)}</span>{" "}
      <span className="text-xs">({signedPct(d.diffPct)})</span>
    </span>
  );
}

function Price({ value, pack }: { value: number; pack: string }) {
  return (
    <span className="whitespace-nowrap">
      {rm(value)} <span className="text-xs text-muted">/ {pack}</span>
    </span>
  );
}

function SampleTag() {
  const { t } = useI18n();
  return <span className="chip ml-1.5 bg-butter-soft px-1.5 py-0.5 text-[0.6875rem] font-medium text-amber-ink">{t("mpc.sampleTag")}</span>;
}

function IngredientCell({ row }: { row: ComparisonRow }) {
  const { t } = useI18n();
  return (
    <td className="first" data-label="">
      <span>
        <span className="font-medium">{row.ing.name}</span>
        {row.ing.demo && <SampleTag />}
        <span className="mt-0.5 block text-xs font-normal text-muted">
          {t("mpc.kpdnItem", { name: row.market.name, pack: row.market.unitLabel })}
        </span>
      </span>
    </td>
  );
}

function SmeTable({ rows, t }: { rows: ComparisonRow[]; t: Translate }) {
  return (
    <div className="card overflow-x-auto">
      <table className="ledger rt">
        <caption className="sr-only">{t("mpc.smeTitle")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("mpc.colIngredient")}</th>
            <th scope="col" className="num">{t("mpc.colKpdn")}</th>
            <th scope="col" className="num">{t("mpc.colOwn")}</th>
            <th scope="col" className="num">{t("mpc.colDiff")}</th>
            <th scope="col">{t("mpc.colCompare")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.ing.id}>
              <IngredientCell row={r} />
              <td className="num" data-label={t("mpc.colKpdn")}>
                <Price value={r.market.price} pack={r.market.unitLabel} />
              </td>
              <td className="num" data-label={t("mpc.colOwn")}>
                <Price value={r.own.price} pack={r.market.unitLabel} />
              </td>
              <td className="num" data-label={t("mpc.colDiff")}>
                <DiffText d={r.own} />
              </td>
              <td data-label={t("mpc.colCompare")}>
                <VerdictChip d={r.own} who="own" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FranchiseTable({ rows, t }: { rows: ComparisonRow[]; t: Translate }) {
  return (
    <div className="card overflow-x-auto">
      <table className="ledger rt">
        <caption className="sr-only">{t("mpc.frTitle")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("mpc.colIngredient")}</th>
            <th scope="col" className="num">{t("mpc.colHq")}</th>
            <th scope="col" className="num">{t("mpc.colKpdn")}</th>
            <th scope="col" className="num">{t("mpc.colOwnOutlet")}</th>
            <th scope="col" className="num">{t("mpc.colOutletVsHq")}</th>
            <th scope="col" className="num">{t("mpc.colDiffHq")}</th>
            <th scope="col">{t("mpc.colCompare")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.ing.id}>
              <IngredientCell row={r} />
              <td className="num" data-label={t("mpc.colHq")}>
                {r.hq ? <Price value={r.hq.price} pack={r.market.unitLabel} /> : <span className="text-xs text-muted">{t("mpc.notHq")}</span>}
              </td>
              <td className="num" data-label={t("mpc.colKpdn")}>
                <Price value={r.market.price} pack={r.market.unitLabel} />
              </td>
              <td className="num" data-label={t("mpc.colOwnOutlet")}>
                <Price value={r.own.price} pack={r.market.unitLabel} />
              </td>
              <td className="num" data-label={t("mpc.colOutletVsHq")}>
                {r.hq && r.hq.price > 0 ? (
                  <span className={r.own.price > r.hq.price ? "text-loss" : r.own.price < r.hq.price ? "text-gain" : "text-muted"}>
                    <span className="font-semibold">{signedRm(r.own.price - r.hq.price)}</span>{" "}
                    <span className="text-xs">({signedPct(((r.own.price - r.hq.price) / r.hq.price) * 100)})</span>
                  </span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td className="num" data-label={t("mpc.colDiffHq")}>
                {r.hq ? <DiffText d={r.hq} /> : <span className="text-muted">—</span>}
              </td>
              <td data-label={t("mpc.colCompare")}>
                {r.hq ? <VerdictChip d={r.hq} who="hq" /> : <VerdictChip d={r.own} who="own" />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Top of the Market Prices page, chosen by the saved business type:
 *  - SME: the owner's own purchase prices vs KPDN market prices (no HQ).
 *  - Franchise: HQ supply prices vs KPDN market prices, with the outlet's own
 *    price beside them.
 * Reads the shared costing store, so a change in Settings or at sign-up shows
 * here at once. KPDN prices are the national medians from loadMarketRefs.
 */
export default function PriceComparison({ markets, source }: { markets: MarketRef[]; source: string }) {
  const { t } = useI18n();
  const { state } = useCostingState();
  const { ask, dialog } = useConfirm();
  const { loadSample } = useDataActions(ask);

  if (!state) {
    return (
      <section className="mb-8" aria-busy="true">
        <p className="card p-5 text-sm text-muted">{t("mpc.loading")}</p>
      </section>
    );
  }

  const franchise = isFranchise(state);
  const { rows, unmatched: allUnmatched } = compareIngredients(state.ingredients, markets);
  const hqNoMarket = franchise ? state.ingredients.filter((i) => hasHqPrice(i) && !rows.some((r) => r.ing.id === i.id)) : [];
  // Franchise: HQ items without a KPDN price get their own line below.
  const unmatched = franchise ? allUnmatched.filter((i) => !hasHqPrice(i)) : allUnmatched;
  const hqRows = rows.filter((r) => r.hq);
  const shownRows = franchise ? franchiseOrder(rows) : smeOrder(rows);
  const noMarketFile = markets.length === 0;
  // The table (with its banner and notes) only when there is something to compare.
  const showTable = !noMarketFile && (franchise ? hqRows.length > 0 : rows.length > 0);
  const anySample = showTable && (shownRows.some((r) => r.ing.demo) || hqNoMarket.some((i) => i.demo));

  // Summary: SME counts own prices, franchise counts HQ prices.
  const diffs = franchise ? hqRows.map((r) => r.hq as PriceDiff) : rows.map((r) => r.own);
  const above = diffs.filter((d) => d.verdict === "above").length;
  const avg = averagePct(diffs);
  const headingId = "compare-heading";

  return (
    <section className="mb-10" aria-labelledby={headingId}>
      {dialog}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="section-title">
            {t(franchise ? "mpc.frTitle" : "mpc.smeTitle")}
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted">{t(franchise ? "mpc.frIntro" : "mpc.smeIntro")}</p>
        </div>
        <p className="text-xs text-muted">
          {t("mpc.viewFor", { type: t(franchise ? "biz.franchise" : "biz.sme") })}{" "}
          <Link href="/settings" className="text-action">
            {t("mpc.change")}
          </Link>
        </p>
      </div>

      {anySample && (
        <p className="mt-4 rounded-lg border border-butter bg-butter-soft px-4 py-3 text-sm">
          <strong className="font-semibold">{t("mpc.sampleBold")}</strong> {t(franchise ? "mpc.sampleFr" : "mpc.sampleSme")}
        </p>
      )}

      {noMarketFile ? (
        <p className="card mt-4 p-5 text-sm text-muted">{t("mpc.noMarket")}</p>
      ) : franchise && hqRows.length === 0 ? (
        <div className="card mt-4 p-5">
          <p className="font-semibold">{t("mpc.noHqTitle")}</p>
          <p className="mt-1.5 max-w-3xl text-sm text-muted">{t(hqNoMarket.length > 0 ? "mpc.noHqLinked" : "mpc.noHqBody")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/products" className="btn btn-primary">
              {t("mpc.editLink")}
            </Link>
            <button type="button" className="btn" onClick={() => loadSample("franchise")}>
              {t("mpc.loadFrSample")}
            </button>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="card mt-4 p-5">
          <p className="font-semibold">{t("mpc.noRows")}</p>
          <p className="mt-1.5 max-w-3xl text-sm text-muted">{t("mpc.noRowsHint")}</p>
          <div className="mt-4">
            <Link href="/products" className="btn btn-primary">
              {t("mpc.editLink")}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Kpi label={t(franchise ? "mpc.kpiHqCompared" : "mpc.kpiCompared")} value={diffs.length} />
            <Kpi
              label={t(franchise ? "mpc.kpiHqAbove" : "mpc.kpiAbove")}
              value={above}
              accent={above > 0 ? "rise" : "green"}
              tone={above > 0 ? "loss" : undefined}
              note={t("mpc.kpiAboveNote", { n: MARKET_SAME_BAND_PCT })}
            />
            <Kpi
              label={t(franchise ? "mpc.kpiHqAvg" : "mpc.kpiAvg")}
              value={avg === null ? "—" : signedPct(avg)}
              accent={avg !== null && avg > MARKET_SAME_BAND_PCT ? "rise" : avg !== null && avg < -MARKET_SAME_BAND_PCT ? "green" : "amber"}
              note={t("mpc.kpiAvgNote")}
            />
          </dl>
          <div className="mt-4">{franchise ? <FranchiseTable rows={shownRows} t={t} /> : <SmeTable rows={shownRows} t={t} />}</div>
        </>
      )}

      {showTable && (
        <div className="mt-3 flex flex-col gap-1 text-xs text-muted">
          {hqNoMarket.length > 0 && <p>{t("mpc.hqNoMarket", { names: hqNoMarket.map((i) => i.name).join(", ") })}</p>}
          {unmatched.length > 0 && (
            <p>
              {t("mpc.unmatched", { n: unmatched.length, names: unmatched.map((i) => i.name).join(", ") })}{" "}
              <Link href="/products" className="text-action">
                {t("mpc.editLink")}
              </Link>
            </p>
          )}
          <p>{t("mpc.note", { source, n: MARKET_SAME_BAND_PCT })}</p>
          {franchise && <p>{t("hq.note")}</p>}
        </div>
      )}
    </section>
  );
}
