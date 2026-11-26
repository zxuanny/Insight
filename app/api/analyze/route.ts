import {
  marginPct,
  priceForTargetMargin,
  pricingOptions,
  type BiggestIngredient,
  type PricingOptions,
} from "@/lib/costing/calc";
import type {
  AnalyzeErrorCode,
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
 * price / cost / combined options in code, then asks the AI only to explain
 * them (and recommend the option code marked most realistic) in plain
 * English or Bahasa Melayu.
 *
 * Provider, chosen with AI_PROVIDER (server-side env vars only; keys are never
 * sent to the browser):
 *   gemini (default)  GEMINI_API_KEY, GEMINI_MODEL (optional)
 *   ilmu              ILMU_API_KEY, ILMU_MODEL, ILMU_BASE_URL
 *                     (OpenAI-compatible /chat/completions endpoint)
 *
 * Every failure (missing key, network, timeout, 429, unusable answer) comes
 * back as { ok: false, error, message } so the page can say what happened.
 */

const GEMINI_DEFAULT_MODEL = "gemini-flash-latest";
const AI_TIMEOUT_MS = 20_000;
const MAX_PRODUCTS = 100;

function reply(body: AnalyzeResponse, status: number) {
  return Response.json(body, { status });
}

function fail(error: AnalyzeErrorCode, message: string, status: number, missing?: string[]) {
  return reply({ ok: false, error, message, ...(missing ? { missing } : {}) }, status);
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
      id: shortText(p.id, 64) || undefined,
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
    'Return JSON only, no markdown, in this shape: {"summary": string, "products": [{"name": string, "reasons": [string], "advice": string}]}. Keep product names exactly as given.',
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

type ModelOut = { summary?: unknown; products?: { name?: unknown; reasons?: unknown; advice?: unknown }[] };

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

type ProviderConfig = {
  id: "gemini" | "ilmu";
  /** Shown on the page: "Written by Gemini (model)". */
  label: string;
  apiKey: string;
  model: string;
  baseUrl: string;
};

/** Reads the provider settings from server env vars. Returns the names (never
 *  the values) of anything missing. */
function providerConfig(): ProviderConfig | { label: string; missing: string[] } {
  const env = (name: string) => process.env[name]?.trim() ?? "";
  const provider = env("AI_PROVIDER").toLowerCase() || "gemini";

  if (provider === "ilmu") {
    const apiKey = env("ILMU_API_KEY");
    const model = env("ILMU_MODEL");
    const baseUrl = env("ILMU_BASE_URL").replace(/\/+$/, "");
    const missing = [!apiKey && "ILMU_API_KEY", !model && "ILMU_MODEL", !baseUrl && "ILMU_BASE_URL"].filter(
      (x): x is string => !!x,
    );
    if (missing.length) return { label: "ILMU", missing };
    return { id: "ilmu", label: "ILMU", apiKey, model, baseUrl };
  }
  if (provider !== "gemini") return { label: provider, missing: ["AI_PROVIDER (gemini or ilmu)"] };

  const apiKey = env("GEMINI_API_KEY");
  if (!apiKey) return { label: "Gemini", missing: ["GEMINI_API_KEY"] };
  return {
    id: "gemini",
    label: "Gemini",
    apiKey,
    model: env("GEMINI_MODEL") || GEMINI_DEFAULT_MODEL,
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  };
}

/** A failure with the code and HTTP status the page should get. */
class AiError extends Error {
  constructor(
    readonly code: AnalyzeErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Map a non-2xx answer from the AI service to a friendly error. Details are
 *  logged on the server only; the key and raw error never reach the page. */
async function httpError(cfg: ProviderConfig, res: Response): Promise<AiError> {
  const body = await res.text().catch(() => "");
  console.error(`${cfg.label} HTTP ${res.status}: ${body.slice(0, 500)}`);
  if (res.status === 429) {
    return new AiError("rate_limit", 429, `${cfg.label} quota or rate limit reached. Wait a minute and try again.`);
  }
  if (res.status === 401 || res.status === 403) {
    return new AiError("provider_error", 502, `${cfg.label} rejected the API key. Check the key on the server.`);
  }
  if (res.status === 404) {
    return new AiError("provider_error", 502, `${cfg.label} model "${cfg.model}" was not found. Check the model name.`);
  }
  return new AiError("provider_error", 502, `${cfg.label} returned an error (HTTP ${res.status}). Please try again.`);
}

async function callGemini(cfg: ProviderConfig, system: string, user: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(`${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { temperature: 0.4, responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA },
    }),
    signal,
  });
  if (!res.ok) throw await httpError(cfg, res);
  const data = await res.json().catch(() => null);
  const parts: unknown = data?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts.map((p: { text?: unknown }) => (typeof p?.text === "string" ? p.text : "")).join("") : "";
}

/** ILMU: OpenAI-compatible chat completions. */
async function callIlmu(cfg: ProviderConfig, system: string, user: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.4,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal,
  });
  if (!res.ok) throw await httpError(cfg, res);
  const data = await res.json().catch(() => null);
  const content: unknown = data?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

/** Parse the model's JSON, tolerating ```json fences or text around it. Null
 *  if there is no object with a summary or a products list. */
function parseModelJson(text: string): ModelOut | null {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const candidates = [cleaned, cleaned.slice(cleaned.indexOf("{"), cleaned.lastIndexOf("}") + 1)];
  for (const c of candidates) {
    try {
      const out = JSON.parse(c) as ModelOut;
      if (out && typeof out === "object" && (typeof out.summary === "string" || Array.isArray(out.products))) {
        return out;
      }
    } catch {
      // try the next candidate
    }
  }
  return null;
}

async function askModel(cfg: ProviderConfig, system: string, user: string): Promise<ModelOut> {
  const signal = AbortSignal.timeout(AI_TIMEOUT_MS);
  let text: string;
  try {
    text =
      cfg.id === "ilmu" ? await callIlmu(cfg, system, user, signal) : await callGemini(cfg, system, user, signal);
  } catch (err) {
    if (err instanceof AiError) throw err;
    const name = (err as { name?: string })?.name;
    if (name === "TimeoutError" || name === "AbortError" || signal.aborted) {
      throw new AiError("timeout", 504, `${cfg.label} did not answer within ${AI_TIMEOUT_MS / 1000} seconds.`);
    }
    console.error(`${cfg.label} request failed:`, err);
    throw new AiError("network", 502, `Could not reach ${cfg.label}. Check the server's internet connection.`);
  }
  const out = text ? parseModelJson(text) : null;
  if (!out) {
    console.error(`${cfg.label} returned an unusable answer: ${text.slice(0, 300)}`);
    throw new AiError("bad_response", 502, `${cfg.label} sent an answer that could not be read.`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  const cfg = providerConfig();
  if ("missing" in cfg) {
    return fail(
      "missing_key",
      `${cfg.label} needs ${cfg.missing.join(", ")} on the server.`,
      503,
      cfg.missing,
    );
  }

  let req: AnalyzeRequest | null = null;
  try {
    req = parseRequest(await request.json());
  } catch {
    req = null;
  }
  if (!req) return fail("bad_request", "Invalid analysis request.", 400);

  const picked = weakestThree(req);
  if (picked.length === 0) return fail("bad_request", "No product has a selling price above RM 0.", 400);
  const { system, user } = buildPrompt(req, picked);

  let out: ModelOut;
  try {
    out = await askModel(cfg, system, user);
  } catch (err) {
    if (err instanceof AiError) return fail(err.code, err.message, err.status);
    console.error("AI analysis failed:", err);
    return fail("provider_error", "Something went wrong. Please try again.", 500);
  }

  // Numbers always come from code; the model only contributes text.
  const modelProducts = Array.isArray(out.products) ? out.products : [];
  const products: AnalyzedProduct[] = picked.map((p) => {
    const g = modelProducts.find(
      (x) => x && typeof x.name === "string" && x.name.trim().toLowerCase() === p.input.name.trim().toLowerCase(),
    );
    return {
      id: p.input.id,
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

  const summary = typeof out.summary === "string" ? out.summary : "";
  if (!summary && products.every((p) => !p.advice && p.reasons.length === 0)) {
    return fail("bad_response", `${cfg.label} sent an empty answer.`, 502);
  }

  return reply({
    ok: true,
    provider: cfg.label,
    model: cfg.model,
    language: req.language,
    targetMarginPct: req.targetMarginPct,
    summary,
    products,
  }, 200);
}
