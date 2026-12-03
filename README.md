# LakuLaba

LakuLaba shows small Malaysian halal restaurants and kedai makan what each
dish really costs, which ones earn too little margin, and how ingredient market prices
(PriceCatcher) are moving. Built with [Next.js](https://nextjs.org).

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Your products and
ingredients are saved in the browser (localStorage). Use **Load sample data**
on `/products` to start from a sample Malaysian restaurant menu.

### Sample data

`lib/costing/demo.ts` is the one shared demo data source every page reads
(through `lib/costing/store.ts`). It holds a Malaysian halal restaurant menu
(rice dishes, noodles, lauk & sides, drinks: Nasi Lemak, Nasi Goreng Kampung,
Mee Goreng Mamak, Sambal Udang, Teh Tarik, Sirap Bandung and more) and a
franchise outlet (ayam penyet / nasi lemak chain). Every row is marked
`demo: true`. Ingredients linked to a PriceCatcher group start at its
national median; the other prices, portions, selling prices and weekly sales
are illustrative sample values, not verified market prices or real sales.
Costs, gross profit and margins are never stored: they are worked out from
these rows by `lib/costing/calc.ts`. A browser still holding the untouched
old coffee/bakery sample is switched to the restaurant sample once, on load.

## Products & AI advisor

`/products` costs each product from its recipe (packaging included), shows
gross profit and margin (below the healthy margin target in red), runs what-if
price changes, and compares your ingredient prices with PriceCatcher. The
**Healthy margin target** (default 65%) is one setting on `/products`, saved
in localStorage, and every page reads it. Average, highest and lowest margin
count fully costed products only; a product with no recipe shows "—". For each
product below the target, the advice tab shows options worked out in code:
the price needed (flagged "Large increase" above +15%), the cut needed on the
biggest ingredient, and, when neither is reasonable alone, at most +10% on
price plus the remaining cut. The AI is told which one is most realistic.
**Apply** next to a suggested price saves it as the product's new selling price
(after a confirmation), like **Use this price** in the what-if tab. Data is
stored in the browser (localStorage) and starts with the sample restaurant data.
All maths is in `lib/costing/calc.ts`. Every number field (prices, pack sizes,
quantities, what-if %, target margin) is checked; empty, 0 or negative values
show a warning and are never saved.

The **Pricing advice** tab's **Run AI analysis** button calls
`app/api/analyze/route.ts`, which picks the 3 weakest margins and
target-margin prices in code and asks the AI only to explain them (English or
Bahasa Melayu).

### AI settings

All AI settings are server-side env vars. Keys are never sent to the browser.

| Variable | Needed | What it does |
|---|---|---|
| `AI_PROVIDER` | optional | `gemini` (default) or `ilmu` |
| `GEMINI_API_KEY` | for Gemini | Google AI Studio API key |
| `GEMINI_MODELS` | optional | Comma-separated Gemini models, tried in order. Default: `gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.8-flash` |
| `GEMINI_MODEL` | optional | One Gemini model; used only when `GEMINI_MODELS` is not set |
| `ILMU_API_KEY` | for ILMU | ILMU API key |
| `ILMU_MODEL` | for ILMU | ILMU model name |
| `ILMU_BASE_URL` | for ILMU | ILMU OpenAI-compatible API base URL (the route calls `<base>/chat/completions`) |
| `GEMINI_BASE_URL` | optional | Overrides the Gemini API URL (proxy or local testing) |

Example `.env.local` in the project root (git-ignored). These are
placeholders, not real values:

```bash
AI_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODELS=gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.8-flash

# Optional: ILMU is tried last if every Gemini model fails
# (or used alone with AI_PROVIDER=ilmu).
ILMU_API_KEY=your-ilmu-api-key
ILMU_MODEL=your-ilmu-model
ILMU_BASE_URL=https://your-ilmu-endpoint.example/v1
```

Then restart `npm run dev`.

**Model fallback.** The models are tried in order and the first answer wins.
The next model is tried on HTTP 402, 404, 429 or 5xx, a timeout, a network
error or an unreadable answer. HTTP 400/401/403 (bad request or key) skips the
rest of that provider's models. Each model gets 15 seconds and the whole chain
30 seconds. With `AI_PROVIDER=gemini` and every ILMU variable set, ILMU is
tried after all Gemini models. The advice footer shows which model answered,
e.g. "Written by Gemini 3.1 Flash Lite". The server log lists each failed model
with its status code, never the key.

If every model fails (or a key is missing), the tab shows a short message with
**Try again**; all costs, margins and suggested prices keep working.

## Updating prices

The Market Prices page reads `data/market_prices.json`, which
`scripts/update_prices.py` builds from DOSM's
[PriceCatcher](https://open.dosm.gov.my/data-catalogue/pricecatcher) data (CC BY 4.0).

**Run it manually** (Windows uses `py`; elsewhere use `python`):

```bash
py -m pip install -r scripts/requirements.txt
py scripts/update_prices.py
```

To be safe, run it after 9pm MYT. DOSM overwrites the current month's file
daily with data up to the previous day. The catalogue says around 12:00 MYT,
but the file server's timestamps have shown 20:00 MYT. The script:

- downloads the current and previous month's files into `.pricecatcher_cache/`
  (git-ignored), skipping files whose `Last-Modified` header hasn't changed;
- downloads `lookup_item` and `lookup_premise` fresh on every run;
- uses only market premises (supermarkets, hypermarkets, mini markets, sundry
  shops, wet markets, wholesalers) for ingredient prices, and only restaurant,
  food-court and Medan Selera premises for ready food and drink selling prices
  (none of the Sep-Dec 2026 PriceCatcher files had restaurant rows, so that
  section stays hidden until they do);
- uses only nationwide survey days (at least half of all states), and drops any
  item group with fewer than 3 such days in the last 30 days. Dropped groups and
  the reason are written to the JSON and printed. Nothing is estimated or filled in.

Item codes and groups are configured at the top of the script: restaurant
ingredients (rice, chicken, prawns, eggs, santan, shallots, garlic, ginger,
chilli, cucumber, kangkung, potato, lime, peanuts, kicap, curry powder, sugar,
cooking oil, tea, Milo, krimer manis...) and restaurant dishes/drinks.

**Daily workflow.** `.github/workflows/update-prices.yml` runs the same script
twice a day, at 05:00 UTC (13:00 MYT) and 13:00 UTC (21:00 MYT), so either
upload time is caught on the same day. Each run skips downloads that haven't
changed (`Last-Modified`) and commits `data/market_prices.json` only if it
changed. It can also be started by hand from the Actions tab
(`workflow_dispatch`).

## Deploy

LakuLaba is a standard Next.js app (`npm run build`, `npm start`), so it runs
on Vercel or any Node host. Set the AI env vars above in the host's settings,
never in client code.
