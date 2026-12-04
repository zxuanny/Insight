"use client";

import { useId, useRef } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { FILTERS, SORTS, type Filter, type Sort, type View } from "./filtering";

const SORT_LABEL: Record<Sort, MessageKey> = {
  default: "mp.sortDefault",
  name: "mp.sortName",
  "price-desc": "mp.sortPriceDesc",
  "price-asc": "mp.sortPriceAsc",
  rise: "mp.sortRise",
  drop: "mp.sortDrop",
  change30: "mp.sortChange30",
  recent: "mp.sortRecent",
};

const FILTER_LABEL: Record<Filter, MessageKey> = {
  all: "mp.fAll",
  daily: "mp.fDaily",
  weekly: "mp.fWeekly",
  monthly: "mp.fMonthly",
};

/** Search box, sort menu, frequency chips and the result count. */
export default function MarketToolbar({
  view,
  shown,
  total,
  onChange,
}: {
  view: View;
  shown: number;
  total: number;
  onChange: (patch: Partial<View>) => void;
}) {
  const { t } = useI18n();
  const searchId = useId();
  const sortId = useId();
  const input = useRef<HTMLInputElement>(null);

  function clear() {
    onChange({ q: "" });
    input.current?.focus();
  }

  return (
    <div className="mb-5 flex flex-col gap-3">
      <div className="flex gap-3 max-[760px]:flex-col">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={searchId} className="sr-only">
            {t("mp.searchLabel")}
          </label>
          <input
            ref={input}
            id={searchId}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={80}
            className="field !min-h-11 w-full !pr-12 [&::-webkit-search-cancel-button]:appearance-none"
            placeholder={t("mp.searchPh")}
            value={view.q}
            onChange={(e) => onChange({ q: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Escape" && view.q) {
                e.preventDefault();
                clear();
              }
            }}
          />
          {view.q && (
            <button
              type="button"
              onClick={clear}
              aria-label={t("mp.searchClear")}
              title={t("mp.searchClear")}
              className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"
            >
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor={sortId} className="shrink-0 text-sm font-medium text-muted">
            {t("mp.sort")}
          </label>
          <select id={sortId} className="field !min-h-11 min-w-0 max-[760px]:flex-1" value={view.sort} onChange={(e) => onChange({ sort: e.target.value as Sort })}>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(SORT_LABEL[s])}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("mp.filterLabel")}>
          {FILTERS.map((f) => (
            <button key={f} type="button" className="tab !min-h-11" aria-pressed={view.updated === f} onClick={() => onChange({ updated: f })}>
              {t(FILTER_LABEL[f])}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm text-muted">
          {t("mp.showing", { n: shown, total })}
        </p>
      </div>
    </div>
  );
}
