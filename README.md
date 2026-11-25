This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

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
price plus the remaining cut. Gemini is told which one is most realistic. Data is
stored in the browser (localStorage) and starts with demo bakery data. All
maths is in `lib/costing/calc.ts`.

The **AI advisor** tab calls `app/api/analyze/route.ts`, which picks the 3
weakest margins and target-margin prices in code and asks Google Gemini only
to explain them (English or Bahasa Melayu). To enable it, create `.env.local`
in the project root (it is git-ignored):

```bash
GEMINI_API_KEY=your-key-from-aistudio.google.com
# optional, defaults to gemini-flash-latest
# GEMINI_MODEL=gemini-2.5-flash
```

Then restart `npm run dev`. The key is only read on the server. Without it,
the tab shows a setup message and everything else keeps working.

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
  food-court and Medan Selera premises for ready-drink selling prices;
- uses only nationwide survey days (at least half of all states), and drops any
  item group with fewer than 3 such days in the last 30 days. Dropped groups and
  the reason are written to the JSON and printed. Nothing is estimated or filled in.

Item codes and groups are configured at the top of the script.

**Daily workflow.** `.github/workflows/update-prices.yml` runs the same script
twice a day, at 05:00 UTC (13:00 MYT) and 13:00 UTC (21:00 MYT), so either
upload time is caught on the same day. Each run skips downloads that haven't
changed (`Last-Modified`) and commits `data/market_prices.json` only if it
changed. It can also be started by hand from the Actions tab
(`workflow_dispatch`).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
