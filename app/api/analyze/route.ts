import {
  marginPct,
  priceForTargetMargin,
  pricingOptions,
  type BiggestIngredient,
  type PricingOptions,
} from "@/lib/costing/calc";
import type {
  AnalyzeProductInput,
  AnalyzeRequest,
  AnalyzeResponse,
  AnalyzedProduct,
} from "@/lib/costing/analysis";

/**
 * POST /api/analyze — profit advice for the weakest-margin products.
 *
 * The client sends numbers already computed in lib/costing/calc.ts. This
 * route picks the 3 weakest margins, the target-margin prices and the
 * price / cost / combined options in code, then asks Gemini only to explain
 * them (and recommend the option code marked most realistic) in plain
 * English or Bahasa Melayu.
 * GEMINI_API_KEY is read on the server and never sent to the browser.
 */

const DEFAULT_MODEL = "gemini-flash-latest";
const MAX_PRODUCTS = 100;

function reply(body: AnalyzeResponse, status: number) {
  return Response.json(body, { status });
}

function isNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

function shortText(x: unknown, max = 80): string {
  return typeof x === "string" ? x.slice(0, max) : "";
}

/** Accept the client's biggest ingredient only if its cost is sane (more
 *  than 0 and not more than the whole cost per item). */
function parseBiggest(x: unknown, costPerItem: number): BiggestIngredient | null {
  if (!x || typeof x !== "object") return null;
  const b = x as Partial<BiggestIngredient>;
  if (!shortText(b.name) || !isNum(b.costPerItem)) return null;
  if (b.costPerItem <= 0 || b.costPerItem > costPerItem + 1e-9) return null;
  return { name: shortText(b.name), costPerItem: b.costPerItem };
}

function parseRequest(body: unknown): AnalyzeRequest | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Partial<AnalyzeRequest>;
  if (b.language !== "en" && b.language !== "ms") return null;
  if (!isNum(b.targetMarginPct) || b.targetMarginPct <= 0 || b.targetMarginPct >= 95) return null;
  if (!Array.isArray(b.products) || b.products.length === 0 || b.products.length > MAX_PRODUCTS) return null;

  const products: AnalyzeProductInput[] = [];
  for (const p of b.products as AnalyzeProductInput[]) {
    if (!p || !isNum(p.sellingPrice) || !isNum(p.costPerItem) || !shortText(p.name)) return null;
    products.push({
      name: shortText(p.name),
      sellingPrice: p.sellingPrice,
      costPerItem: p.costPerItem,
      grossProfit: p.sellingPrice - p.costPerItem,
      // Recomputed here rather than trusted from the client.
      marginPct: marginPct(p.sellingPrice, p.costPerItem),
      complete: p.complete !== false,
      topCosts: (Array.isArray(p.topCosts) ? p.topCosts : []).slice(0, 6)
        .filter((c) => c && isNum(c.costPerItem) && isNum(c.sharePct))
        .map((c) => ({ ingredient: shortText(c.ingredient), costPerItem: c.costPerItem, sharePct: c.sharePct })),
      packagingCostPerItem: isNum(p.packagingCostPerItem) ? p.packagingCostPerItem : 0,
      marketSignals: (Array.isArray(p.marketSignals) ? p.marketSignals : []).slice(0, 10)
        .filter((s) => s && isNum(s.youPayVsMarketPct) && isNum(s.marketWeeklyChangePct))
        .map((s) => ({
          ingredient: shortText(s.ingredient),
          youPayVsMarketPct: s.youPayVsMarketPct,
          marketWeeklyChangePct: s.marketWeeklyChangePct,
        })),
      biggestIngredient: parseBiggest(p.biggestIngredient, p.costPerItem),
    });
  }
  return { language: b.language, targetMarginPct: b.targetMarginPct, products };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Code-side selection and maths for the 3 weakest products. */
function weakestThree(req: AnalyzeRequest) {
  return [...req.products]
    .filter((p) => p.marginPct !== null)
    .sort((a, b) => (a.marginPct as number) - (b.marginPct as number))
    .slice(0, 3)
    .map((p) => {
      const suggested = priceForTargetMargin(p.costPerItem, req.targetMarginPct);
      const alreadyAtTarget = (p.marginPct as number) >= req.targetMarginPct;
      return {
        input: p,
        suggestedPrice: alreadyAtTarget ? null : suggested,
        marginAtSuggestedPct:
          !alreadyAtTarget && suggested !== null ? marginPct(suggested, p.costPerItem) : null,
        alreadyAtTarget,
        // Price / cost / combined options, same function the page uses.
        options: pricingOptions(
          { sellingPrice: p.sellingPrice, costPerItem: p.costPerItem, biggest: p.biggestIngredient },
          req.targetMarginPct,
        ),
      };
    });
}

const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

/** Options as the model sees them: rounded, plain names. */
function optionsForPrompt(o: PricingOptions | null) {
  if (!o) return null;
  return {
    recommended_option: o.recommended,
    price_option: o.price && {
      new_price_rm: r2(o.price.newPrice),
      increase_pct: r1(o.price.increasePct),
      margin_after_pct: r1(o.price.marginPctAfter),
      large_increase_customers_may_notice: o.price.large,
    },
    cost_option: o.cost && {
      ingredient: o.cost.ingredient,
      cut_ingredient_cost_by_pct: o.cost.cutPct,
      saving_per_item_rm: r2(o.cost.savingPerItem),
      margin_after_pct: r1(o.cost.marginPctAfter),
      possible: o.cost.possible,
    },
    combined_option: o.combined && {
      new_price_rm: r2(o.combined.newPrice),
      increase_pct: r1(o.combined.increasePct),
      ingredient: o.combined.ingredient,
      cut_ingredient_cost_by_pct: o.combined.cutPct,
      saving_per_item_rm: r2(o.combined.savingPerItem),
      margin_after_pct: r1(o.combined.marginPctAfter),
      possible: o.combined.possible,
    },
  };
}

type Picked = ReturnType<typeof weakestThree>[number];

function buildPrompt(req: AnalyzeRequest, picked: Picked[]): { system: string; user: string } {
  const lang = req.language === "ms" ? "simple Bahasa Melayu" : "simple English";
  const system = [
    "You are a friendly profit advisor for a small Malaysian bakery owner.",
    `Write in ${lang}. Short sentences. No jargon.`,
    "All numbers are already calculated. Use ONLY the numbers given; never calculate, invent or change a number, price or percentage.",
    "For each product, give 1-3 likely reasons for the weak margin based on its cost breakdown, packaging cost and market signals, and one practical piece of advice.",
    "If a suggested price is given, you may mention it exactly as given. If the product is already at the target, say so.",
    "Products below the target have pricing_options worked out in code: a price_option (flagged large_increase_customers_may_notice when above +15%), a cost_option (cutting the cost of the biggest ingredient: a smaller portion or a cheaper supplier) and sometimes a combined_option (a small price rise plus a smaller cut).",
    "In 'advice', recommend the option named in recommended_option, in plain words, quoting its numbers exactly as given. You may mention one alternative in a short sentence. If the price option is flagged as a large increase, say customers may notice it.",
    "If cost data is marked incomplete, say the margin may be wrong until the recipe is fixed.",
    "Return JSON only, matching the schema. Keep product names exactly as given.",
  ].join("\n");

  const user = JSON.stringify({
    target_margin_pct: req.targetMarginPct,
    weakest_products: picked.map((p) => ({
      name: p.input.name,
      selling_price_rm: r2(p.input.sellingPrice),
      cost_per_item_rm: r2(p.input.costPerItem),
      gross_profit_rm: r2(p.input.grossProfit),
      margin_pct: p.input.marginPct === null ? null : r2(p.input.marginPct),
      cost_data_complete: p.input.complete,
      biggest_ingredient_costs: p.input.topCosts,
      packaging_cost_per_item_rm: r2(p.input.packagingCostPerItem),
      market_signals: p.input.marketSignals,
      suggested_price_rm: p.suggestedPrice,
      margin_at_suggested_price_pct: p.marginAtSuggestedPct === null ? null : r2(p.marginAtSuggestedPct),
      already_at_target: p.alreadyAtTarget,
      pricing_options: optionsForPrompt(p.options),
    })),
    other_products_margin_pct: req.products
      .filter((p) => !picked.some((x) => x.input.name === p.name))
      .map((p) => ({ name: p.name, margin_pct: p.marginPct === null ? null : r2(p.marginPct) })),
  });
  return { system, user };
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    products: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          reasons: { type: "ARRAY", items: { type: "STRING" } },
          advice: { type: "STRING" },
        },
        required: ["name", "reasons", "advice"],
      },
    },
  },
  required: ["summary", "products"],
};

type GeminiOut = { summary?: unknown; products?: { name?: unknown; reasons?: unknown; advice?: unknown }[] };

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return reply({
      ok: false,
      error: "missing_key",
      message:
        "AI analysis is not set up: GEMINI_API_KEY is missing. Add it to .env.local and restart the server. All costs and margins on this page still work without it.",
    }, 503);
  }

  let req: AnalyzeRequest | null = null;
  try {
    req = parseRequest(await request.json());
  } catch {
    req = null;
  }
  if (!req) {
    return reply({ ok: false, error: "bad_request", message: "Invalid analysis request." }, 400);
  }

  const picked = weakestThree(req);
  if (picked.length === 0) {
    return reply({ ok: false, error: "bad_request", message: "No product has a selling price above RM 0." }, 400);
  }
  const { system, user } = buildPrompt(req, picked);
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  let out: GeminiOut;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(45_000),
      },
    );
    if (!res.ok) {
      // Log details server-side only; never forward the key or raw error.
      console.error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`);
      const hint =
        res.status === 400 || res.status === 401 || res.status === 403
          ? "Check that GEMINI_API_KEY is valid."
          : res.status === 404
            ? `Model "${model}" was not found; set GEMINI_MODEL in .env.local.`
            : res.status === 429
              ? "Rate limit reached; try again in a minute."
              : "Please try again.";
      return reply({ ok: false, error: "gemini_error", message: `Gemini request failed (HTTP ${res.status}). ${hint}` }, 502);
    }
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? "")
      .join("");
    if (!text) throw new Error("empty response");
    out = JSON.parse(text) as GeminiOut;
  } catch (err) {
    console.error("Gemini call failed:", err);
    return reply({ ok: false, error: "gemini_error", message: "Gemini did not return a usable answer. Please try again." }, 502);
  }

  // Numbers always come from code; Gemini only contributes text.
  const products: AnalyzedProduct[] = picked.map((p) => {
    const g = out.products?.find(
      (x) => typeof x.name === "string" && x.name.trim().toLowerCase() === p.input.name.trim().toLowerCase(),
    );
    return {
      name: p.input.name,
      sellingPrice: p.input.sellingPrice,
      costPerItem: p.input.costPerItem,
      marginPct: p.input.marginPct,
      suggestedPrice: p.suggestedPrice,
      marginAtSuggestedPct: p.marginAtSuggestedPct,
      alreadyAtTarget: p.alreadyAtTarget,
      reasons: Array.isArray(g?.reasons)
        ? g.reasons.filter((r): r is string => typeof r === "string").slice(0, 3)
        : [],
      advice: typeof g?.advice === "string" ? g.advice : "",
    };
  });

  return reply({
    ok: true,
    model,
    language: req.language,
    targetMarginPct: req.targetMarginPct,
    summary: typeof out.summary === "string" ? out.summary : "",
    products,
  }, 200);
}
