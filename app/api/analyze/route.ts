import {
  marginPct,
  priceForTargetMargin,
  pricingOptions,
  type BiggestIngredient,
  type PricingOptions,
} from "@/lib/costing/calc";
import { RAISE_VERDICTS, formatRmInText, type FranchiseCheck } from "@/lib/costing/analysis";
import type { RaiseVerdict } from "@/lib/costing/calc";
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
 * Models are tried in order until one answers (server-side env vars only;
 * keys are never sent to the browser):
 *   AI_PROVIDER=gemini (default)  GEMINI_API_KEY plus GEMINI_MODELS
 *     (comma-separated) or GEMINI_MODEL (one model); then ILMU last if all
 *     ILMU_* vars are set.
 *   AI_PROVIDER=ilmu              ILMU_API_KEY, ILMU_MODEL, ILMU_BASE_URL
 *     (OpenAI-compatible /chat/completions endpoint).
 * The next model is tried on 402, 404, 429, 5xx, timeout, network error or an
 * unreadable answer; 400/401/403 skip that provider's other models. Each model
 * gets 15 s and the whole chain 30 s.
 *
 * If every model fails, the reply is { ok: false, error, message } so the
 * page can say what happened.
 */

/** Fastest first: in local tests gemini-3.8-flash often needed 8-15 s and hit
 *  the per-model limit, while flash-lite answered in about 2 s. */
const GEMINI_DEFAULT_MODELS = "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.8-flash";
/** Overridable with GEMINI_BASE_URL (for a proxy or a local mock). */
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const AI_MODEL_TIMEOUT_MS = 15_000;
const AI_TOTAL_TIMEOUT_MS = 30_000;

/** Vercel function limit for this route (seconds). Above the 30 s model
 *  budget so the route's own timeout message always gets back to the page. */
export const maxDuration = 60;
/** Don't start another model with less time than this left. */
const MIN_ATTEMPT_MS = 1_000;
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
        .filter(
          (s) => s && isNum(s.youPayVsMarketPct) && (s.marketWeeklyChangePct === null || isNum(s.marketWeeklyChangePct)),
        )
        .map((s) => ({
          ingredient: shortText(s.ingredient),
          youPayVsMarketPct: s.youPayVsMarketPct,
          marketWeeklyChangePct: s.marketWeeklyChangePct,
          ...(s.fromHq === true ? { fromHq: true } : {}),
        })),
      biggestIngredient: parseBiggest(p.biggestIngredient, p.costPerItem),
      ...(b.businessType === "franchise" ? parseFranchise(p.franchise) : {}),
    });
  }
  return {
    language: b.language,
    targetMarginPct: b.targetMarginPct,
    roundingStep: b.roundingStep === 0.5 ? 0.5 : 0.1,
    priceTargetPct: isNum(b.priceTargetPct) && b.priceTargetPct > 0 && b.priceTargetPct < 95 ? b.priceTargetPct : b.targetMarginPct,
    products,
    ...(b.businessType === "franchise" ? { businessType: "franchise" as const } : {}),
  };
}

const numOrNull = (x: unknown): number | null => (isNum(x) ? x : null);

/** The page's "Can I raise my price?" check for one product; dropped unless
 *  the verdict is one of the known codes. */
function parseFranchise(x: unknown): { franchise: FranchiseCheck } | Record<string, never> {
  if (!x || typeof x !== "object") return {};
  const f = x as Partial<FranchiseCheck>;
  if (!RAISE_VERDICTS.includes(f.verdict as RaiseVerdict)) return {};
  const rrp = numOrNull(f.hqRecommendedPrice);
  return {
    franchise: {
      hqRecommendedPrice: rrp !== null && rrp > 0 ? rrp : null,
      sellingVsRrpPct: numOrNull(f.sellingVsRrpPct),
      priceNeeded: numOrNull(f.priceNeeded),
      neededVsRrpPct: numOrNull(f.neededVsRrpPct),
      supplyVsMarketPct: numOrNull(f.supplyVsMarketPct),
      verdict: f.verdict as RaiseVerdict,
    },
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Code-side selection and maths for the 3 weakest products. */
function weakestThree(req: AnalyzeRequest) {
  return [...req.products]
    .filter((p) => p.marginPct !== null)
    .sort((a, b) => (a.marginPct as number) - (b.marginPct as number))
    .slice(0, 3)
    .map((p) => {
      const suggested = priceForTargetMargin(p.costPerItem, req.priceTargetPct ?? req.targetMarginPct, req.roundingStep ?? 0.1);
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
          req.roundingStep ?? 0.1,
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
    req.businessType === "franchise"
      ? "You are a friendly profit advisor for the owner of a small halal restaurant franchise outlet in Malaysia."
      : "You are a friendly profit advisor for the owner of a small Malaysian halal restaurant (kedai makan) selling dishes like nasi lemak, nasi goreng, mee goreng, lauk and drinks such as teh tarik.",
    `Write in ${lang}. Short sentences. No jargon.`,
    "Base every reason only on the ingredients listed for that product. Practical restaurant ideas you may use when they fit: portion control for protein (chicken, prawns, eggs) and rice; weighing sambal and santan per plate; making sambal and rempah in bigger batches; filtering frying oil and tracking how much is used, within food-safety limits; buying rice, cooking oil and chicken in bulk or from a wholesaler; comparing supplier prices with the KPDN market price; set meals that pair a dish with a drink. Never suggest non-halal ingredients.",
    "All numbers are already calculated. Use ONLY the numbers given; never calculate, invent or change a number, price or percentage.",
    "For each product, give 1-3 likely reasons for the weak margin based on its cost breakdown, packaging cost and market signals, and one practical piece of advice.",
    "If a suggested price is given, you may mention it exactly as given. If the product is already at the target, say so.",
    "Products below the target have pricing_options worked out in code: a price_option (flagged large_increase_customers_may_notice when above +15%), a cost_option (cutting the cost of the biggest ingredient: a smaller portion or a cheaper supplier) and sometimes a combined_option (a small price rise plus a smaller cut).",
    "In 'advice', recommend the option named in recommended_option, in plain words, quoting its numbers exactly as given. You may mention one alternative in a short sentence. If the price option is flagged as a large increase, say customers may notice it.",
    "If cost data is marked incomplete, say the margin may be wrong until the recipe is fixed.",
    'Return JSON only, no markdown, in this shape: {"summary": string, "products": [{"name": string, "reasons": [string], "advice": string}]}. Keep product names exactly as given.',
    ...(req.businessType === "franchise"
      ? [
          "This shop is a franchise outlet. Some ingredients are supplied by HQ (the franchisor): market_signals with from_hq true compare HQ's supply price with the KPDN market price.",
          "Each product may have can_i_raise_price, worked out in code: hq_recommended_price_rm (HQ's recommended selling price), price_needed_for_target_rm, needed_vs_hq_recommended_pct, hq_supply_vs_market_pct and a verdict: no_change, room_to_raise, raise_carefully (the price needed is above HQ's recommendation) or talk_to_hq (HQ's supply prices are well above the market, so talk to HQ about supply costs before raising prices).",
          "Follow the verdict in 'advice' and quote its numbers exactly as given.",
          "When a product has hq_recommended_price_rm, HQ sets its selling price: do not tell the owner to change that price themselves. If a higher price is needed, say to suggest it to HQ, and focus the advice on what the outlet controls: portion size, waste, packaging and its own (non-HQ) supplier prices.",
          "Never say a price is not allowed or that the owner is breaking a rule; when a price change is worth raising, suggest checking the franchise agreement with HQ.",
        ]
      : []),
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
      market_signals: p.input.marketSignals.map((s) => ({
        ingredient: s.ingredient,
        you_pay_vs_market_pct: s.youPayVsMarketPct,
        market_weekly_change_pct: s.marketWeeklyChangePct,
        ...(s.fromHq ? { from_hq: true } : {}),
      })),
      suggested_price_rm: p.suggestedPrice,
      margin_at_suggested_price_pct: p.marginAtSuggestedPct === null ? null : r2(p.marginAtSuggestedPct),
      already_at_target: p.alreadyAtTarget,
      pricing_options: optionsForPrompt(p.options),
      ...(p.input.franchise
        ? {
            can_i_raise_price: {
              hq_recommended_price_rm: p.input.franchise.hqRecommendedPrice,
              selling_vs_hq_recommended_pct: r1(p.input.franchise.sellingVsRrpPct),
              price_needed_for_target_rm: p.input.franchise.priceNeeded,
              needed_vs_hq_recommended_pct: r1(p.input.franchise.neededVsRrpPct),
              hq_supply_vs_market_pct: r1(p.input.franchise.supplyVsMarketPct),
              verdict: p.input.franchise.verdict,
            },
          }
        : {}),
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
// Providers and the model chain
// ---------------------------------------------------------------------------

/** One model to try: provider, model id and connection details. */
type Attempt = {
  provider: "gemini" | "ilmu";
  /** "Gemini" / "ILMU", used in messages and logs. */
  label: string;
  model: string;
  apiKey: string;
  baseUrl: string;
};

const env = (name: string) => process.env[name]?.trim() ?? "";

/** Gemini model ids from GEMINI_MODELS (comma-separated), else GEMINI_MODEL,
 *  else the default list. Duplicates and blanks are dropped. */
function geminiModels(): string[] {
  const raw = env("GEMINI_MODELS") || env("GEMINI_MODEL") || GEMINI_DEFAULT_MODELS;
  return [...new Set(raw.split(",").map((m) => m.trim()).filter(Boolean))];
}

/** ILMU settings, or the names (never values) of the missing ones. */
function ilmuAttempt(): Attempt | { missing: string[] } {
  const apiKey = env("ILMU_API_KEY");
  const model = env("ILMU_MODEL");
  const baseUrl = env("ILMU_BASE_URL").replace(/\/+$/, "");
  const missing = [!apiKey && "ILMU_API_KEY", !model && "ILMU_MODEL", !baseUrl && "ILMU_BASE_URL"].filter(
    (x): x is string => !!x,
  );
  return missing.length ? { missing } : { provider: "ilmu", label: "ILMU", model, apiKey, baseUrl };
}

/** The ordered list of models to try, from server env vars only.
 *  AI_PROVIDER=gemini (default): every Gemini model, then ILMU last if all
 *  ILMU_* vars are set. AI_PROVIDER=ilmu: ILMU only. */
function modelChain(): { attempts: Attempt[] } | { label: string; missing: string[] } {
  const provider = env("AI_PROVIDER").toLowerCase() || "gemini";
  const ilmu = ilmuAttempt();

  if (provider === "ilmu") {
    return "missing" in ilmu ? { label: "ILMU", missing: ilmu.missing } : { attempts: [ilmu] };
  }
  if (provider !== "gemini") return { label: provider, missing: ["AI_PROVIDER (gemini or ilmu)"] };

  const apiKey = env("GEMINI_API_KEY");
  const baseUrl = (env("GEMINI_BASE_URL") || GEMINI_BASE_URL).replace(/\/+$/, "");
  const attempts: Attempt[] = apiKey
    ? geminiModels().map((model) => ({ provider: "gemini", label: "Gemini", model, apiKey, baseUrl }))
    : [];
  if (!("missing" in ilmu)) attempts.push(ilmu);
  return attempts.length ? { attempts } : { label: "Gemini", missing: ["GEMINI_API_KEY"] };
}

/** "gemini-3.8-flash" -> "Gemini 3.8 Flash"; ILMU -> "ILMU (model)". */
function modelDisplayName(a: Pick<Attempt, "provider" | "model">): string {
  if (a.provider === "ilmu") return `ILMU (${a.model})`;
  const words = a.model
    .replace(/^models\//, "")
    .replace(/^gemini-/i, "")
    .split("-")
    .filter(Boolean)
    .map((w) => (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
  return ["Gemini", ...words].join(" ");
}

/** A failed attempt. `next` says whether the next model should be tried
 *  (402, 404, 429, 5xx, timeout, network, unreadable answer); a bad request
 *  or rejected key (400, 401, 403) skips the provider's remaining models. */
class AiError extends Error {
  constructor(
    readonly code: AnalyzeErrorCode,
    readonly reason: string,
    readonly next: "model" | "provider",
  ) {
    super(reason);
  }
}

/** Turn a non-2xx answer into an AiError. The response body is read but not
 *  logged: only the status goes to the server log, never the key. */
async function httpError(res: Response): Promise<AiError> {
  await res.text().catch(() => "");
  const s = res.status;
  if (s === 429) return new AiError("rate_limit", "HTTP 429", "model");
  if (s === 402 || s === 404 || s >= 500) return new AiError("provider_error", `HTTP ${s}`, "model");
  return new AiError("provider_error", `HTTP ${s}`, "provider");
}

async function callGemini(a: Attempt, system: string, user: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(`${a.baseUrl}/models/${encodeURIComponent(a.model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": a.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { temperature: 0.4, responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA },
    }),
    signal,
  });
  if (!res.ok) throw await httpError(res);
  const data = await res.json().catch(() => null);
  const parts: unknown = data?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts.map((p: { text?: unknown }) => (typeof p?.text === "string" ? p.text : "")).join("") : "";
}

/** ILMU: OpenAI-compatible chat completions. */
async function callIlmu(a: Attempt, system: string, user: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(`${a.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${a.apiKey}` },
    body: JSON.stringify({
      model: a.model,
      temperature: 0.4,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal,
  });
  if (!res.ok) throw await httpError(res);
  const data = await res.json().catch(() => null);
  const content: unknown = data?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

/** Parse the model's JSON, tolerating ```json fences or text around it. Null
 *  unless it has a non-empty summary or at least one product with advice or
 *  reasons. */
function parseModelJson(text: string): ModelOut | null {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const candidates = [cleaned, cleaned.slice(cleaned.indexOf("{"), cleaned.lastIndexOf("}") + 1)];
  for (const c of candidates) {
    try {
      const out = JSON.parse(c) as ModelOut;
      if (!out || typeof out !== "object") continue;
      const hasSummary = typeof out.summary === "string" && out.summary.trim() !== "";
      const hasAdvice =
        Array.isArray(out.products) &&
        out.products.some((p) => p && ((typeof p.advice === "string" && p.advice.trim()) || Array.isArray(p.reasons)));
      if (hasSummary || hasAdvice) return out;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

/** One attempt, limited to `timeoutMs`. */
async function askModel(a: Attempt, system: string, user: string, timeoutMs: number): Promise<ModelOut> {
  const signal = AbortSignal.timeout(timeoutMs);
  let text: string;
  try {
    text = a.provider === "ilmu" ? await callIlmu(a, system, user, signal) : await callGemini(a, system, user, signal);
  } catch (err) {
    if (err instanceof AiError) throw err;
    const name = (err as { name?: string })?.name;
    if (name === "TimeoutError" || name === "AbortError" || signal.aborted) {
      throw new AiError("timeout", `timeout after ${Math.round(timeoutMs / 1000)} s`, "model");
    }
    throw new AiError("network", `network error (${name ?? "unknown"})`, "model");
  }
  const out = text ? parseModelJson(text) : null;
  if (!out) throw new AiError("bad_response", "unreadable or empty answer", "model");
  return out;
}

/** Try each model in order until one answers. 15 s per model, 30 s in all.
 *  Failures are logged server-side (model + status/reason only). */
async function runChain(
  attempts: Attempt[],
  system: string,
  user: string,
): Promise<{ ok: true; out: ModelOut; used: Attempt } | { ok: false; errors: { a: Attempt; e: AiError }[]; outOfTime: boolean }> {
  const deadline = Date.now() + AI_TOTAL_TIMEOUT_MS;
  const errors: { a: Attempt; e: AiError }[] = [];
  const skipped = new Set<Attempt["provider"]>();
  for (const a of attempts) {
    if (skipped.has(a.provider)) continue;
    const left = deadline - Date.now();
    if (left < MIN_ATTEMPT_MS) {
      console.warn(`AI analysis: out of time (${AI_TOTAL_TIMEOUT_MS / 1000} s) before trying ${a.label} ${a.model}`);
      return { ok: false, errors, outOfTime: true };
    }
    try {
      const out = await askModel(a, system, user, Math.min(AI_MODEL_TIMEOUT_MS, left));
      if (errors.length) console.warn(`AI analysis: answered by ${a.label} ${a.model} after ${errors.length} failure(s)`);
      return { ok: true, out, used: a };
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError("provider_error", "unexpected error", "model");
      console.warn(`AI analysis: ${a.label} ${a.model} failed: ${e.reason}`);
      errors.push({ a, e });
      if (e.next === "provider") skipped.add(a.provider);
    }
  }
  return { ok: false, errors, outOfTime: false };
}

/** The friendly error for "every model failed". Rate limit wins (wait and
 *  retry), then timeout, then the last failure. Which models failed and why
 *  stays in the server log only. */
function chainFailure(errors: { a: Attempt; e: AiError }[], outOfTime: boolean) {
  console.warn(
    `AI analysis: all models failed: ${errors.map(({ a, e }) => `${a.label} ${a.model} (${e.reason})`).join(", ") || "none tried"}`,
  );
  const codes = errors.map(({ e }) => e.code);
  const code: AnalyzeErrorCode = codes.includes("rate_limit")
    ? "rate_limit"
    : outOfTime || (codes.length > 0 && codes.every((c) => c === "timeout"))
      ? "timeout"
      : (codes.at(-1) ?? "provider_error");
  const status = code === "rate_limit" ? 429 : code === "timeout" ? 504 : 502;
  const lead =
    code === "rate_limit"
      ? "Quota or rate limit reached. Wait a minute and try again."
      : code === "timeout"
        ? `No AI model answered within ${AI_TOTAL_TIMEOUT_MS / 1000} seconds.`
        : `None of the ${errors.length} AI model${errors.length === 1 ? "" : "s"} could answer. Please try again later.`;
  return fail(code, lead, status);
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  const chain = modelChain();
  if ("missing" in chain) {
    return fail("missing_key", `${chain.label} needs ${chain.missing.join(", ")} on the server.`, 503, chain.missing);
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

  const result = await runChain(chain.attempts, system, user);
  if (!result.ok) return chainFailure(result.errors, result.outOfTime);
  const { out, used } = result;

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
      // Money in the model's words is reformatted to "RM 3.50", like the page.
      reasons: Array.isArray(g?.reasons)
        ? g.reasons.filter((r): r is string => typeof r === "string").slice(0, 3).map(formatRmInText)
        : [],
      advice: typeof g?.advice === "string" ? formatRmInText(g.advice) : "",
    };
  });

  return reply({
    ok: true,
    provider: used.label,
    model: used.model,
    modelName: modelDisplayName(used),
    language: req.language,
    targetMarginPct: req.targetMarginPct,
    summary: typeof out.summary === "string" ? formatRmInText(out.summary) : "",
    products,
  }, 200);
}

