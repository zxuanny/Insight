"""
PriceCatcher price updater.

Source: https://open.dosm.gov.my/data-catalogue/pricecatcher (DOSM / KPDN, CC BY 4.0)

- Downloads every monthly parquet covering the longest history window (90
  days, for monthly-surveyed groups; at least the current and previous
  month). The current month's file
  is overwritten daily around 12:00 MYT with data up to the previous day, so
  run this after 12:00 MYT. Unchanged files are not re-downloaded (HTTP
  Last-Modified / If-Modified-Since).
- Downloads lookup_item and lookup_premise fresh on every run.
- Ingredient prices: market premises only (supermarkets, hypermarkets, mini
  markets, sundry shops, wet markets, wholesalers).
- Selling prices of ready drinks/food: restaurant / food-court premises only.
- National and per-state medians, computed only from nationwide survey days.
  Per-state medians are kept for every survey day in the history window
  (by_state_history), not just the latest.
  Nothing is estimated or filled in: groups without enough survey days are
  dropped and listed in the output.
- Groups marked "cadence": "monthly" (tea, Milo) use a 90-day window, need
  only 1 nationwide survey day, and compare with the previous survey day.

Writes data/market_prices.json.

Usage:
    pip install -r scripts/requirements.txt
    python scripts/update_prices.py      (Windows: py scripts/update_prices.py)
"""

import io
import json
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests

# ---------------------------------------------------------------------------
# Data source
# ---------------------------------------------------------------------------
BASE_URL = "https://storage.data.gov.my/pricecatcher"
MONTH_URL = BASE_URL + "/pricecatcher_{month}.parquet"          # month = YYYY-MM
LOOKUP_ITEM_URL = BASE_URL + "/lookup_item.parquet"
LOOKUP_PREMISE_URL = BASE_URL + "/lookup_premise.parquet"
SOURCE = "PriceCatcher, DOSM (CC BY 4.0)"

# ---------------------------------------------------------------------------
# Premise filters (premise_type is whitespace-stripped first: "Pasar Basah "
# exists in the lookup alongside "Pasar Basah").
# ---------------------------------------------------------------------------
MARKET_PREMISE_TYPES = {
    "Pasar Raya / Supermarket",
    "Hypermarket",
    "Pasar Mini",
    "Kedai Runcit",
    "Pasar Basah",
    "Borong",
}

def is_restaurant_premise(premise_type: str) -> bool:
    return premise_type.startswith("Restoran") or premise_type in {"Medan Selera", "Foodcourt"}

# ---------------------------------------------------------------------------
# Coverage rules
# ---------------------------------------------------------------------------
HISTORY_DAYS = 30        # chart window, and the window coverage is measured in
CHANGE_DAYS = 7          # weekly change compares with the last survey day >= 7 days earlier
MONTH_CHANGE_DAYS = 30   # 30-day change, same rule
# A "nationwide survey day" covers at least this share of all states seen in
# the data. Packaged goods get one roughly weekly, plus small 1–3 state days
# that would skew the national median; only nationwide days are used.
NATIONWIDE_STATE_SHARE = 0.5
MIN_NATIONWIDE_DAYS = 3  # within HISTORY_DAYS, else the group is dropped
MAX_STALENESS_DAYS = 14  # latest nationwide day must be this recent vs the data's latest date

# Coverage rules per survey cadence. A group opts in with "cadence": "monthly".
# Monthly items (e.g. fresh milk, code 224) get one nationwide survey day about
# every four weeks (2026: 24 Aug, 21 Sep, 26 Oct, 23 Nov), so they look back
# further, accept a single survey day, and compare with the previous survey day
# that exists instead of "a week earlier". Their 30-day change is not given.
CADENCE_RULES = {
    "weekly": {"history_days": HISTORY_DAYS, "min_days": MIN_NATIONWIDE_DAYS,
               "max_staleness_days": MAX_STALENESS_DAYS},
    "monthly": {"history_days": 90, "min_days": 1, "max_staleness_days": 45},
}
MAX_HISTORY_DAYS = max(r["history_days"] for r in CADENCE_RULES.values())

# ---------------------------------------------------------------------------
# Ingredients. Each group lists one or more variants; every variant has one
# unit (checked at runtime). The best-covered variant (most nationwide survey
# days, then most rows) is used. Codes inside a variant are pooled into one
# median, so only pool brands of the same product and pack size.
# ---------------------------------------------------------------------------
INGREDIENT_GROUPS = [
    # --- Protein --------------------------------------------------------------
    {"group": "chicken", "variants": [
        {"name": "Chicken (Standard)", "codes": [1]},       # AYAM BERSIH - STANDARD
        {"name": "Chicken Breast", "codes": [1551]},        # DADA AYAM (CHICKEN KEEL)
    ]},
    {"group": "eggs", "variants": [
        {"name": "Eggs (Grade A, 10)", "codes": [118]},     # TELUR AYAM GRED A, 10 biji
        {"name": "Eggs (Grade A, tray)", "codes": [1109]},  # TELUR AYAM GRED A, 30 biji
    ]},
    # Prawn sizes differ a lot in price, so each size is its own variant.
    {"group": "prawns", "variants": [
        {"name": "Prawns (Vannamei, 41-60/kg)", "codes": [1555]},  # UDANG PUTIH/VANNAMEI (TERNAK)
        {"name": "Prawns (White, 41-60/kg)", "codes": [1391]},     # UDANG PUTIH BESAR 41-60
    ]},
    # Ikan bilis, tauhu, tempe, tauge, kuey teow, evaporated and condensed milk
    # had no market rows in Sep-Nov 2026; they are listed so they appear as
    # soon as KPDN surveys them again (until then they are only in
    # dropped_ingredients).
    {"group": "anchovies", "variants": [
        {"name": "Anchovies (Ikan Bilis, Grade B)", "codes": [148]},  # IKAN BILIS GRED B (KOPEK)
    ]},
    {"group": "tofu", "variants": [
        {"name": "Tofu (Firm)", "codes": [1945]},           # TAUHU (JENIS KERAS), sekeping
    ]},
    {"group": "tempe", "variants": [
        {"name": "Tempe", "codes": [1946]},                 # TEMPE (BUNGKUSAN PLASTIK), sekeping
    ]},
    # --- Rice and noodles -----------------------------------------------------
    # Single-brand variants: pooling brands made the median follow the brand
    # mix in the sample. Checked 2026-12-03 over Nov 2026: the local SST5%
    # packs (992, 1581, 1445) had under 3 nationwide survey days; these
    # imported 10 kg packs had 5.
    {"group": "rice", "variants": [
        {"name": "White Rice (imported, 10 kg)", "codes": [2066]},  # BERAS PUTIH CAP FAIZA EMAS (IMPORT)
        {"name": "White Rice (imported, 10 kg)", "codes": [904]},   # BERAS SUPER CAP RAMBUTAN 5% (IMPORT)
        {"name": "White Rice (imported, 10 kg)", "codes": [1583]},  # BERAS SUPER CAP JATI TWR 5% (IMPORT)
    ]},
    {"group": "yellow_noodles", "variants": [
        {"name": "Yellow Noodles (fresh)", "codes": [1483]},  # MEE KUNING BASAH, +-450g
    ]},
    {"group": "kuey_teow", "variants": [
        {"name": "Kuey Teow (fresh)", "codes": [1484]},     # KUETIAU BASAH, +-450g
    ]},
    # --- Vegetables, aromatics and chilli -------------------------------------
    {"group": "red_onion", "variants": [
        {"name": "Shallots / Red Onion (India)", "codes": [1442]},    # BAWANG KECIL MERAH BIASA IMPORT (INDIA)
        {"name": "Shallots / Red Onion (Thailand)", "codes": [132]},  # BAWANG KECIL MERAH IMPORT (THAILAND)
    ]},
    {"group": "onion", "variants": [
        {"name": "Big Onion (India)", "codes": [1440]},     # BAWANG BESAR IMPORT (INDIA)
    ]},
    {"group": "garlic", "variants": [
        {"name": "Garlic (China)", "codes": [1564]},        # BAWANG PUTIH IMPORT (CHINA)
    ]},
    {"group": "ginger", "variants": [
        {"name": "Ginger (mature)", "codes": [95]},         # HALIA BASAH (TUA)
    ]},
    {"group": "red_chilli", "variants": [
        {"name": "Red Chilli", "codes": [94]},              # CILI MERAH - MINYAK
        {"name": "Red Chilli", "codes": [93]},              # CILI MERAH - KULAI
    ]},
    {"group": "dried_chilli", "variants": [
        {"name": "Dried Chilli", "codes": [1899]},          # CILI KERING KERINTING
        {"name": "Dried Chilli", "codes": [1900]},          # CILI KERING LEPER
    ]},
    {"group": "cucumber", "variants": [
        {"name": "Cucumber", "codes": [113]},               # TIMUN
    ]},
    {"group": "bean_sprouts", "variants": [
        {"name": "Bean Sprouts", "codes": [1561]},          # TAUGE KACANG HIJAU
    ]},
    {"group": "kangkung", "variants": [
        {"name": "Kangkung (Water Spinach)", "codes": [1559]},  # KANGKUNG
    ]},
    {"group": "potato", "variants": [
        {"name": "Potato (Holland)", "codes": [861]},       # UBI KENTANG HOLLAND
        {"name": "Potato (China)", "codes": [1131]},        # UBI KENTANG IMPORT (CHINA)
    ]},
    {"group": "lime", "variants": [
        {"name": "Calamansi Lime (Limau Kasturi)", "codes": [1928]},  # LIMAU KASTURI
        {"name": "Lime (Limau Nipis)", "codes": [1132]},              # LIMAU NIPIS
    ]},
    {"group": "peanuts", "variants": [
        {"name": "Peanuts (imported)", "codes": [368]},     # KACANG TANAH (IMPORT)
    ]},
    # --- Santan, sauces and spices --------------------------------------------
    {"group": "coconut_milk", "variants": [
        {"name": "Coconut Milk (fresh santan)", "codes": [103]},  # SANTAN KELAPA SEGAR (BIASA), 1kg
        {"name": "Coconut Milk (Kara)", "codes": [1611]},         # SANTAN KELAPA KARA, 200 ml
    ]},
    {"group": "soy_sauce", "variants": [
        {"name": "Sweet Soy Sauce (Kicap Manis)", "codes": [1135]},  # KICAP MANIS ADABI, 340ml
        {"name": "Sweet Soy Sauce (Kicap Manis)", "codes": [1828]},  # KICAP SOYA PEKAT MANIS CAP AYAM, 330 ml
    ]},
    {"group": "curry_powder", "variants": [
        {"name": "Meat Curry Powder", "codes": [1570]},     # SERBUK KARI AYAM DAN DAGING ADABI, 250 g
        {"name": "Meat Curry Powder", "codes": [1572]},     # SERBUK KARI DAGING BABAS, 250 g
    ]},
    {"group": "sugar", "variants": [
        {"name": "White Sugar", "codes": [1589, 1590]},     # GULA PUTIH BERTAPIS KASAR / HALUS
    ]},
    # Cooking oil 1kg is split in two: subsidised polybag oil (918) costs about a
    # third of bottled oil, so pooling it would distort the median.
    {"group": "cooking_oil_bottled", "variants": [
        # RED EAGLE, NEPTUNE, KNIFE, BURUH, SERI MURNI, VESAWIT, SAJI, ALIF, ADELA GOLD
        {"name": "Cooking Oil (Bottled)",
         "codes": [1091, 1092, 1093, 1094, 1100, 267, 1937, 1940, 1934]},
    ]},
    {"group": "cooking_oil_polybag", "variants": [
        {"name": "Cooking Oil (Subsidised Polybag)", "codes": [918]},  # MINYAK MASAK PAKET
    ]},
    # --- Drinks ---------------------------------------------------------------
    # Tea and Milo are surveyed nationwide about once a month. Tea dust
    # 1084/1647 and Milo 1636/1637 had no rows Aug-Nov 2026, so tea is Boh tea
    # bags only and Milo 900 g is the variant usually picked. Single-brand:
    # pooling Boh with Lipton made the median follow the brand mix.
    {"group": "tea", "cadence": "monthly", "variants": [
        {"name": "Tea Bags (Boh)", "codes": [180]},         # TEH BOH (UNCANG), 100 beg
    ]},
    {"group": "milo", "cadence": "monthly", "variants": [
        {"name": "Milo", "codes": [1636]},                  # 400 g
        {"name": "Milo", "codes": [1637]},                  # 1kg
        {"name": "Milo", "codes": [2114]},                  # 900 g
    ]},
    {"group": "evaporated", "variants": [
        # SUSU SEJAT IDEAL / KRIMER SEJAT CARNATION / SAJI / F&N, 390g
        {"name": "Evaporated Milk / Creamer", "codes": [320, 1463, 1871, 1952]},
    ]},
    {"group": "condensed", "variants": [
        {"name": "Sweetened Condensed Milk", "codes": [1618]},  # SUSU ISIAN PEKAT MANIS CAP F & N
    ]},
    {"group": "krimer_manis", "variants": [
        # KRIMER MANIS CAP JUNJUNG / F&N / GOLD COIN / TEAPOT / SAJI, 500 g
        {"name": "Sweetened Creamer (Krimer Manis)", "codes": [388, 883, 884, 1873, 1953]},
    ]},
]

# Ready food and drinks (item_group "MAKANAN SIAP MASAK"), restaurant premises
# only: what Malaysian restaurants charge for dishes like the ones on the
# sample menu. Each item is its own group.
SELLING_ITEMS = [
    {"name": "Nasi Lemak (Berbungkus)", "codes": [1159]},
    {"name": "Nasi Lemak (Sepinggan)", "codes": [1160]},
    {"name": "Nasi Goreng Kampung", "codes": [1167]},
    {"name": "Nasi Goreng Cina", "codes": [1169]},
    {"name": "Nasi + Sayur + Ayam", "codes": [1162]},
    {"name": "Mi Goreng Mamak", "codes": [1731]},
    {"name": "Kuetiau Goreng Biasa", "codes": [1739]},
    {"name": "Ayam Goreng", "codes": [1198]},
    {"name": "Telur Dadar", "codes": [1233]},
    {"name": "Sayur Kangkung Goreng Belacan", "codes": [1216]},
    {"name": "Teh Tarik Panas", "codes": [1789]},
    {"name": "Teh Ais", "codes": [1792]},
    {"name": "Milo Ais", "codes": [1865]},
    {"name": "Sirap Bandung Ais", "codes": [1869]},
    {"name": "Limau Ais", "codes": [1794]},
]
SELLING_ITEM_GROUP = "MAKANAN SIAP MASAK"

# ---------------------------------------------------------------------------
# Download helpers
# ---------------------------------------------------------------------------

def log(msg: str = "") -> None:
    print(msg, flush=True)

def fetch_cached(url: str, dest: Path) -> Path | None:
    """GET url into dest, skipping the body if the server says it is unchanged
    since the Last-Modified value saved from the previous download.
    Returns dest, or None if the file does not exist on the server (404)."""
    meta = dest.with_name(dest.name + ".last-modified")
    headers = {}
    if dest.exists() and meta.exists():
        headers["If-Modified-Since"] = meta.read_text(encoding="utf-8").strip()
    r = requests.get(url, headers=headers, timeout=180)
    if r.status_code == 304:
        log(f"  {dest.name}: unchanged since {headers['If-Modified-Since']}, using cache")
        return dest
    if r.status_code == 404:
        log(f"  {dest.name}: not published (404)")
        return None
    r.raise_for_status()
    dest.write_bytes(r.content)
    last_modified = r.headers.get("Last-Modified")
    if last_modified:
        meta.write_text(last_modified, encoding="utf-8")
    elif meta.exists():
        meta.unlink()
    log(f"  {dest.name}: downloaded {len(r.content) // 1024} KB (Last-Modified: {last_modified})")
    return dest

def fetch_lookup(url: str) -> pd.DataFrame:
    """Lookups are small and downloaded fresh on every run (no local copy)."""
    r = requests.get(url, timeout=120)
    r.raise_for_status()
    log(f"  {url.rsplit('/', 1)[-1]}: downloaded {len(r.content) // 1024} KB "
        f"(Last-Modified: {r.headers.get('Last-Modified')})")
    return pd.read_parquet(io.BytesIO(r.content))

def previous_month(d: date) -> date:
    return (d.replace(day=1) - timedelta(days=1)).replace(day=1)

def months_to_load(today: date, days_back: int) -> list[date]:
    """First day of every month from today's back to the one holding
    today - days_back, newest first (at least the current and previous)."""
    oldest = min((today - timedelta(days=days_back)).replace(day=1),
                 previous_month(today.replace(day=1)))
    months, m = [], today.replace(day=1)
    while m >= oldest:
        months.append(m)
        m = previous_month(m)
    return months

def load_prices(cache_dir: Path) -> tuple[pd.DataFrame, list[str]]:
    """Every month covering the longest history window (MAX_HISTORY_DAYS), each
    through the Last-Modified cache. The current month may not exist yet at
    the start of a month; missing months are skipped."""
    frames, months = [], []
    for month in months_to_load(date.today(), MAX_HISTORY_DAYS):
        tag = month.strftime("%Y-%m")
        path = fetch_cached(MONTH_URL.format(month=tag), cache_dir / f"pricecatcher_{tag}.parquet")
        if path is not None:
            frames.append(pd.read_parquet(path))
            months.append(tag)
    if not frames:
        raise RuntimeError("No PriceCatcher monthly file is available for the history window")
    return pd.concat(frames, ignore_index=True), months

# ---------------------------------------------------------------------------
# Calculations
# ---------------------------------------------------------------------------

def normalise_unit(unit: str) -> str:
    # Lookup units are inconsistently spaced ("250 g" vs "227g").
    return re.sub(r"(\d)\s+(g|kg|ml)\b", r"\1\2", str(unit).strip(), flags=re.IGNORECASE)

def variant_unit(items: pd.DataFrame, name: str, codes: list[int]) -> str:
    missing = [c for c in codes if c not in items.index]
    if missing:
        raise RuntimeError(f"'{name}': item codes {missing} are not in lookup_item")
    units = {normalise_unit(u) for u in items.loc[codes, "unit"]}
    if len(units) != 1:
        raise RuntimeError(f"'{name}': codes {codes} have mixed units {sorted(units)}")
    return units.pop()

def nationwide_days(sub: pd.DataFrame, min_states: int) -> pd.Index:
    states_per_day = sub.groupby("date")["state"].nunique()
    return states_per_day[states_per_day >= min_states].index

def assess(sub: pd.DataFrame, cutoff: date, latest_date: date, min_states: int, rules: dict) -> dict:
    """Coverage of one variant inside the history window."""
    days = sorted(d for d in nationwide_days(sub, min_states) if d >= cutoff)
    return {
        "nationwide_days": len(days),
        "last_nationwide_day": days[-1] if days else None,
        "rows": int((sub["date"] >= cutoff).sum()),
        "ok": len(days) >= rules["min_days"]
              and (latest_date - days[-1]).days <= rules["max_staleness_days"],
    }

def describe_coverage(cov: dict, rules: dict) -> str:
    last = cov["last_nationwide_day"]
    return (f"{cov['nationwide_days']} nationwide survey days in the last {rules['history_days']} days "
            f"(need {rules['min_days']}), {cov['rows']} rows"
            + (f", last nationwide day {last}" if last else ""))

def build_series(sub: pd.DataFrame, name: str, unit: str, codes: list[int],
                 cutoff: date, min_states: int, cadence: str = "weekly") -> dict:
    """National/state medians on nationwide survey days only."""
    sub = sub[sub["date"].isin(nationwide_days(sub, min_states))]
    all_points = [
        {"date": str(d), "price": round(float(p), 2)}
        for d, p in sub.groupby("date")["price"].median().sort_index().items()
    ]
    history = [h for h in all_points if h["date"] >= str(cutoff)]
    as_of = history[-1]["date"]
    latest_price = history[-1]["price"]

    def on_or_before(days_back: int) -> dict | None:
        ref = str(date.fromisoformat(as_of) - timedelta(days=days_back))
        earlier = [h for h in all_points if h["date"] <= ref]
        return earlier[-1] if earlier else None

    def pct(prev: float) -> float:
        return round((latest_price - prev) / prev * 100, 2) if prev else 0.0

    if cadence == "monthly":
        # The previous nationwide survey day that exists (about a month back).
        # With a single survey day there is nothing to compare: change 0 vs
        # itself, flagged by previous_date == as_of.
        earlier = [h for h in all_points if h["date"] < as_of]
        week_ref = earlier[-1] if earlier else history[-1]
        month_ref = None   # "30-day change" would really span ~2 surveys; not given
    else:
        week_ref = on_or_before(CHANGE_DAYS) or history[0]
        month_ref = on_or_before(MONTH_CHANGE_DAYS)   # None if data doesn't reach back

    latest_rows = sub[sub["date"] == date.fromisoformat(as_of)]
    by_state = {
        str(state): round(float(grp["price"].median()), 2)
        for state, grp in latest_rows.groupby("state")
        if pd.notna(state) and str(state).strip()
    }

    # Each state's median on the same nationwide survey days as `history`
    # (so only the last HISTORY_DAYS days), aligned index-for-index with it.
    # None where that state had no rows on that day: nothing is filled in.
    hist_days = [date.fromisoformat(h["date"]) for h in history]
    in_window = sub[sub["date"].isin(hist_days) & sub["state"].notna()]
    state_medians = in_window.groupby([in_window["state"].astype(str).str.strip(), "date"])["price"].median()
    by_state_history = {}
    for state in sorted(state_medians.index.get_level_values(0).unique()):
        if not state:
            continue
        per_day = state_medians.loc[state]
        by_state_history[state] = [
            round(float(per_day[d]), 2) if d in per_day.index else None for d in hist_days
        ]

    return {
        "name": name,
        "unit": unit,
        # "weekly" (the default rules) or "monthly"; previous_* is then the
        # previous survey day, not the one a week earlier.
        "cadence": cadence,
        "window_days": CADENCE_RULES[cadence]["history_days"],
        "item_codes": codes,
        "pricecatcher_items": sorted(sub["item"].unique().tolist()),
        "survey_days": len(history),
        "as_of": as_of,
        "latest_price": latest_price,
        "previous_price": week_ref["price"],
        "previous_date": week_ref["date"],
        "change_pct": pct(week_ref["price"]),
        "price_30d": month_ref["price"] if month_ref else None,
        "price_30d_date": month_ref["date"] if month_ref else None,
        "change_30d_pct": pct(month_ref["price"]) if month_ref else None,
        "history": history,
        "by_state": by_state,
        # {state: [price or null, ...]} aligned with `history` dates.
        "by_state_history": by_state_history,
    }

def compute(df: pd.DataFrame, items: pd.DataFrame, groups: list[dict],
            latest_date: date, min_states: int, label: str) -> tuple[list, list]:
    results, dropped = [], []
    log(f"\n{label}:")
    for g in groups:
        cadence = g.get("cadence", "weekly")
        rules = CADENCE_RULES[cadence]
        cutoff = latest_date - timedelta(days=rules["history_days"] - 1)
        candidates = []
        for v in g["variants"]:
            unit = variant_unit(items, v["name"], v["codes"])
            sub = df[df["item_code"].isin(v["codes"])]
            candidates.append((v, unit, sub, assess(sub, cutoff, latest_date, min_states, rules)))
        # Best-covered variant: most nationwide days, then most rows.
        v, unit, sub, cov = max(candidates, key=lambda c: (c[3]["nationwide_days"], c[3]["rows"]))
        tried = "; ".join(f"{c[0]['codes']} {c[1]}: {c[3]['nationwide_days']}d/{c[3]['rows']}r"
                          for c in candidates)
        if not cov["ok"]:
            reason = describe_coverage(cov, rules)
            log(f"  DROP {g['group']:<22} best {v['codes']} {unit}: {reason}  [{tried}]")
            dropped.append({"group": g["group"], "name": v["name"],
                            "item_codes": [c for x in g["variants"] for c in x["codes"]],
                            "reason": reason})
            continue
        series = build_series(sub, v["name"], unit, v["codes"], cutoff, min_states, cadence)
        series["group"] = g["group"]
        log(f"  OK   {g['group']:<22} {v['codes']} {unit}: RM {series['latest_price']:.2f} "
            f"as of {series['as_of']}, {series['survey_days']} survey days in {rules['history_days']}d, "
            f"vs RM {series['previous_price']:.2f} on {series['previous_date']}  [{tried}]")
        results.append(series)
    return results, dropped

# ---------------------------------------------------------------------------

def main() -> None:
    # Windows consoles default to cp1252; don't crash on non-ASCII log output.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    repo_root = Path(__file__).resolve().parent.parent
    cache_dir = repo_root / ".pricecatcher_cache"
    cache_dir.mkdir(exist_ok=True)
    out_path = repo_root / "data" / "market_prices.json"
    out_path.parent.mkdir(exist_ok=True)

    log("Lookups (fresh):")
    items = fetch_lookup(LOOKUP_ITEM_URL)
    premises = fetch_lookup(LOOKUP_PREMISE_URL)
    log("Monthly prices:")
    prices, months = load_prices(cache_dir)

    premises["premise_type"] = premises["premise_type"].astype("string").str.strip()
    items_idx = items.set_index("item_code")

    df = (prices
          .merge(items[["item_code", "item", "item_group"]], on="item_code", how="left")
          .merge(premises[["premise_code", "premise_type", "state"]], on="premise_code", how="left"))
    df["date"] = pd.to_datetime(df["date"]).dt.date
    df["price"] = pd.to_numeric(df["price"], errors="coerce")
    df = df.dropna(subset=["price", "date"])

    latest_date = df["date"].max()
    cutoff = latest_date - timedelta(days=HISTORY_DAYS - 1)
    n_states = int(df["state"].nunique())
    min_states = max(1, int(-(-n_states * NATIONWIDE_STATE_SHARE // 1)))  # ceil
    log(f"\n{len(df):,} rows from {months}, {df['date'].min()} to {latest_date}; "
        f"window from {cutoff} ({HISTORY_DAYS}d; monthly groups "
        f"{CADENCE_RULES['monthly']['history_days']}d); "
        f"nationwide day = >= {min_states} of {n_states} states")

    ptype = df["premise_type"].fillna("")
    market = df[ptype.isin(MARKET_PREMISE_TYPES)]
    restaurant = df[ptype.map(is_restaurant_premise) & (df["item_group"] == SELLING_ITEM_GROUP)]
    log(f"Market rows: {len(market):,}; restaurant ready-food rows: {len(restaurant):,}")

    ingredients, dropped_ingredients = compute(
        market, items_idx, INGREDIENT_GROUPS, latest_date, min_states, "Ingredients")
    selling, dropped_selling = compute(
        restaurant, items_idx,
        [{"group": s["name"], "variants": [s]} for s in SELLING_ITEMS],
        latest_date, min_states, "Selling prices (restaurants)")

    if not ingredients:
        sys.exit("ERROR: no ingredient passed the coverage rules; market_prices.json left unchanged.")

    payload = {
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": SOURCE,
        "data_months": months,
        "latest_date": str(latest_date),
        "coverage_rules": {
            "window_days": HISTORY_DAYS,
            "nationwide_day_min_states": min_states,
            "states_in_data": n_states,
            "min_nationwide_days": MIN_NATIONWIDE_DAYS,
            "max_staleness_days": MAX_STALENESS_DAYS,
            # Groups with "cadence": "monthly" use these instead.
            "monthly": CADENCE_RULES["monthly"],
        },
        "ingredients": ingredients,
        "dropped_ingredients": dropped_ingredients,
        "selling_prices": selling,
        "dropped_selling_prices": dropped_selling,
        "selling_prices_restaurant_rows": int(len(restaurant)),
    }

    text = json.dumps(payload, indent=2, ensure_ascii=False)
    # Keep the file small: write arrays of plain numbers/nulls (state
    # histories, item codes) on one line instead of one value per line.
    text = re.sub(
        r"\[\s*((?:-?\d+(?:\.\d+)?|null)(?:,\s*(?:-?\d+(?:\.\d+)?|null))*)\s*\]",
        lambda m: "[" + ", ".join(v.strip() for v in m.group(1).split(",")) + "]",
        text,
    )
    tmp = out_path.with_suffix(".json.tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(out_path)
    log(f"\nWrote {out_path} ({out_path.stat().st_size // 1024} KB): "
        f"{len(ingredients)} ingredients ({len(dropped_ingredients)} dropped), "
        f"{len(selling)} selling prices ({len(dropped_selling)} dropped)")

if __name__ == "__main__":
    main()
