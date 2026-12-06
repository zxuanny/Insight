# LakuLaba

**Costs & profit for your shop.** LakuLaba helps Malaysian kedai makan, hawker stalls, cafés and franchise outlets see what each dish really costs, which dishes earn too little, and how ingredient market prices are moving. The AI advisor then explains the problem in plain English or Bahasa Melayu.

Live site: **https://insightlakulaba.vercel.app**

Built for **UNLOCK: The AI & Young Professionals Summit**.

---

## What it does

| Page | What you can do |
|---|---|
| **Dashboard** | See monthly revenue, cost and gross profit, how many dishes are below your margin target, and market price rises that affect you |
| **Menu Costing** | Add dishes with their recipe (ingredients, portions, packaging, batch yield, weekly sales). Cost, margin and gross profit are worked out for every dish. Search, sort, what-if price changes and menu scan (import a menu from a photo or PDF) |
| **AI Profit Advisor** | For each dish below target: the price needed, the ingredient cut needed, or a mix of both. AI explains the 3 lowest-margin dishes in plain language. Apply a suggested price in one tap |
| **Market Prices** | KPDN / PriceCatcher prices for common restaurant ingredients, with trends, and a comparison against what you pay |
| **Reports** | Print or export (CSV) all dishes, dishes below target, or risky dishes |
| **Settings** | Profile, business details, language (EN / BM), margin target, rounding, notifications, password, example menu and data reset |

### SME vs Franchise

Each account chooses its business type at sign-up. The type is fixed for that account.

| | SME | Franchise outlet |
|---|---|---|
| Market Prices | Your purchase price vs KPDN | HQ price, KPDN price and your outlet price side by side, with *Outlet vs HQ* and *HQ vs KPDN* |
| Products | You set every price | HQ recommended selling price and HQ supply prices can be recorded |
| AI advice | Can suggest a new selling price | Does not change HQ-set prices; suggests raising them with HQ and focuses on what the outlet controls (portions, waste, own suppliers) |

New accounts can start **empty** or **with an example menu** (an example Malaysian restaurant for SME, an example ayam penyet / nasi lemak outlet for franchise). Example rows are marked "Example" and can be cleared at any time in Settings.

> **AI disclaimer.** Advice is AI-generated and can be wrong. Prices are estimates from your recipes and KPDN data, not financial advice. Check the numbers before changing your menu.

---

## Tech stack

- **Next.js 16** (App Router), **React 19**, **TypeScript**, **Tailwind CSS 4**
- **Supabase**: email + password accounts (Auth) and data storage (Postgres with Row Level Security)
- **Google Gemini** for the AI advisor and menu scan (optional **ILMU** fallback)
- **DOSM PriceCatcher** open data (CC BY 4.0) for market prices, updated by a GitHub Action
- Hosted on **Vercel**

All costing maths (cost, margin, suggested prices, what-if) is done in code in `lib/costing/calc.ts`. The AI only explains the numbers; it never calculates them.

---

## Run it locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev
```

Open http://localhost:3000.

### Environment variables

Put these in `.env.local` locally, and in **Vercel → Settings → Environment Variables** (tick Production and Preview) for the live site. `NEXT_PUBLIC_*` values are built into the site, so **redeploy after changing them**.

| Variable | Needed | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Supabase **anon / publishable** key. Never use the `service_role` / secret key |
| `GEMINI_API_KEY` | for AI | Google AI Studio API key (server only) |
| `AI_PROVIDER` | optional | `gemini` (default) or `ilmu` |
| `GEMINI_MODELS` | optional | Comma-separated Gemini models, tried in order |
| `ILMU_API_KEY`, `ILMU_MODEL`, `ILMU_BASE_URL` | optional | ILMU fallback, tried after Gemini |

AI keys are only used on the server (`app/api/`) and never sent to the browser. Without an AI key, every cost, margin and suggested price still works; only the written AI explanation is unavailable.

### Database setup (Supabase)

1. In the Supabase **SQL Editor**, run `supabase/migrations/20261206000000_accounts.sql`. It creates:
   - `profiles`: business type (`sme` / `franchise`) and shop name per user
   - `costing_state`: each user's menu, ingredients and settings

   Row Level Security is on for both tables: a signed-in user can only read and write their own rows, and anonymous visitors can read nothing.
2. **Authentication → URL Configuration:** set Site URL to your site (e.g. `https://insightlakulaba.vercel.app`) and add `http://localhost:3000/**` to Redirect URLs.
3. **Authentication → Email:** turn "Confirm email" off if you want new users to sign in straight away.

---

## Market prices

`data/market_prices.json` is built by `scripts/update_prices.py` from DOSM [PriceCatcher](https://open.dosm.gov.my/data-catalogue/pricecatcher) data. It keeps only market premises (supermarkets, wet markets, wholesalers and similar) and nationwide survey days, and skips any item with too little recent data. Nothing is estimated or filled in.

The GitHub Action `.github/workflows/update-prices.yml` runs it twice a day (13:00 and 21:00 MYT) and commits the file only when prices changed. It can also be started by hand from the Actions tab.

To run it yourself:

```bash
pip install -r scripts/requirements.txt
python scripts/update_prices.py
```

---

## Project structure

```
app/                 Pages (dashboard, products, market-prices, reports, settings, login, signup, welcome)
app/api/analyze      AI advisor (server)
app/api/menu-scan    Menu import from photo / PDF (server)
lib/costing/         Costing maths, data store, cloud sync, example menus
lib/supabase/        Supabase clients (browser, server, session refresh)
lib/i18n/            English and Bahasa Melayu text
proxy.ts             Sign-in gate: pages need a Supabase session
supabase/migrations  Database schema and security rules
scripts/             PriceCatcher price updater
data/                Market price data used by the app
```

---

## Notes

- Example menu prices, portions and weekly sales are illustrative, not real sales data. Ingredients linked to a PriceCatcher item start at its national median price.
- Market price data: © DOSM, PriceCatcher, licensed under CC BY 4.0.
