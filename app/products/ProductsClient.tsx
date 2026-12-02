"use client";

import { useSearchParams } from "next/navigation";
import { applyPriceChange, applySellingPrice, costAll, marginTarget } from "@/lib/costing/calc";
import { useCostingState } from "@/lib/costing/store";
import type { MarketRef } from "@/lib/costing/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { ReactNode } from "react";
import AiAdvisor from "./AiAdvisor";
import MenuCosting from "./MenuCosting";
import WhatIfPanel from "./WhatIfPanel";

/** /products shows one of three pages, chosen by the sidebar through ?tab=:
 *  Menu Costing (no tab), AI Profit Advisor (?tab=ai) or What-if Simulator
 *  (?tab=whatif). The old ?tab=ingredients link opens Menu Costing, where the
 *  ingredient prices now sit below the product list. */
export default function ProductsClient({
  markets,
  marketSource,
}: {
  markets: MarketRef[];
  marketSource: string;
}) {
  const tab = useSearchParams().get("tab");
  if (tab === "ai" || tab === "whatif") return <AdvisorOrWhatIf which={tab} markets={markets} />;
  return <MenuCosting markets={markets} marketSource={marketSource} />;
}

function PageHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-[18px]">
      <h1 className="page-title">{title}</h1>
      <p className="mt-1.5 text-[15.5px] text-muted">{sub}</p>
    </div>
  );
}

function AdvisorOrWhatIf({ which, markets }: { which: "ai" | "whatif"; markets: MarketRef[] }) {
  const { t } = useI18n();
  const { state, update } = useCostingState();
  let body: ReactNode;
  if (!state) body = <p className="text-sm text-muted">{t("common.loading")}</p>;
  else if (which === "ai")
    body = (
      <AiAdvisor
        state={state}
        costings={costAll(state)}
        markets={markets}
        target={marginTarget(state)}
        onApplyPrice={(id, price) => update((s) => applySellingPrice(s, id, price))}
      />
    );
  else body = <WhatIfPanel state={state} onApply={(id, change) => update((s) => applyPriceChange(s, id, change))} />;
  return (
    <div>
      <PageHead title={t(which === "ai" ? "nav.advisor" : "nav.whatif")} sub={t(which === "ai" ? "adv.sub" : "wi.sub")} />
      {body}
    </div>
  );
}
