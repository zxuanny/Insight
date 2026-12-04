import { isUnit } from "@/lib/costing/calc";
import {
  MENU_SCAN_MAX_BYTES,
  MENU_SCAN_TYPES,
  type MenuScanErrorCode,
  type MenuScanResponse,
  type ScannedItem,
  type ScannedLine,
} from "@/lib/costing/menuScan";
import { CATEGORIES, UNITS, type Category, type MarketRef, type Unit } from "@/lib/costing/types";
import { loadMarketRefs } from "@/lib/market-data";

/**
 * POST /api/menu-scan — read a menu (PDF or photo) and guess each item's
 * ingredients for one serving.
 *
 * Form fields: `file` (PDF, JPEG, PNG, WebP or HEIC, up to 4 MB) and
 * `language` ("en" or "ms"). Gemini only (it reads PDFs and images):
 * GEMINI_API_KEY plus GEMINI_MODELS / GEMINI_MODEL, as for /api/analyze.
 *
 * The AI reads names and printed prices, guesses quantities, picks a KPDN
 * group from the list it is given when the ingredient is the same thing, and
 * estimates a typical shop pack price for every ingredient. Everything is
 * checked here; the page then prices each ingredient in code
 * (lib/costing/menuScan.ts), preferring the owner's own and KPDN prices.
 */

const GEMINI_DEFAULT_MODELS = "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.8-flash";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
/** Reading a whole menu takes longer than writing advice. */
const MODEL_TIMEOUT_MS = 40_000;
const TOTAL_TIMEOUT_MS = 55_000;
const MIN_ATTEMPT_MS = 2_000;
export const maxDuration = 60;

const MAX_ITEMS = 40;
const MAX_LINES = 15;
const MAX_PRICE = 10_000;

const env = (name: string) => process.env[name]?.trim() ?? "";

function reply(body: MenuScanResponse, status = 200) {
  return Response.json(body, { status });
}
function fail(error: MenuScanErrorCode, message: string, status: number) {
  return reply({ ok: false, error, message }, status);
}

// ---------------------------------------------------------------------------
// Prompt and schema
// ---------------------------------------------------------------------------

function buildPrompt(language: "en" | "ms", markets: MarketRef[]): string {
  return [
    "You read restaurant, cafe, stall or bakery menus from Malaysia.",
    "Find every food or drink item for sale on this menu. For each item give:",
    "- name: exactly as written on the menu.",
    `- category: one of ${CATEGORIES.join(", ")}.`,
    "- selling_price_rm: the price printed for it, or null if no price is shown. If there are several sizes, use the regular or smallest one. Never guess a price.",
    "- ingredients: the usual ingredients of ONE serving as sold, with a realistic quantity for a small Malaysian shop.",
    `  Use the unit g for solids, ml for liquids, biji for eggs and pcs for things counted one by one. Allowed units: ${UNITS.join(", ")}.`,
    "  Include every part a customer gets on the plate or in the cup (e.g. nasi lemak: rice, coconut milk, sambal, anchovies, peanuts, cucumber, egg) and anything else that costs money (cooking oil for frying, sauces). Leave out water and salt.",
    "  Only raw ingredients bought from a shop or supplier: never another menu item or a finished dish (for nasi lemak ayam goreng list the rice, coconut milk, sambal, chicken and so on, not \"nasi lemak\").",
    "  A business uses bottled cooking oil: the subsidised polybag oil is for households only.",
    "  When an ingredient matches a KPDN item, use a unit of the same kind as its pack (g or kg for a pack in g or kg, ml or l for liters, biji for eggs).",
    `  Write ingredient names in ${language === "ms" ? "Bahasa Melayu" : "English"}, short and plain (e.g. ${language === "ms" ? '"Beras", "Telur", "Ikan bilis"' : '"Rice", "Egg", "Anchovies (ikan bilis)"'}).`,
    "- market_group: the group id from the KPDN list below if the ingredient is the same product, otherwise null. Do not force a match.",
    "- est_pack_price_rm, est_pack_size, est_pack_unit: a typical Malaysian shop price for a common pack of this ingredient (e.g. a 5 kg bag of rice), so its cost can be estimated.",
    "If the file is not a menu or no items can be read, return an empty items list.",
    "KPDN market items (group | name | pack):",
    ...markets.map((m) => `${m.group} | ${m.name} | ${m.unitLabel}`),
  ].join("\n");
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          category: { type: "STRING", enum: [...CATEGORIES] },
          selling_price_rm: { type: "NUMBER", nullable: true },
          ingredients: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                name: { type: "STRING" },
                quantity: { type: "NUMBER" },
                unit: { type: "STRING", enum: [...UNITS] },
                market_group: { type: "STRING", nullable: true },
                est_pack_price_rm: { type: "NUMBER" },
                est_pack_size: { type: "NUMBER" },
                est_pack_unit: { type: "STRING", enum: [...UNITS] },
              },
              required: ["name", "quantity", "unit", "est_pack_price_rm", "est_pack_size", "est_pack_unit"],
            },
          },
        },
        required: ["name", "category", "ingredients"],
      },
    },
  },
  required: ["items"],
};

// ---------------------------------------------------------------------------
// Checking the model's answer
// ---------------------------------------------------------------------------

const text = (x: unknown, max = 60) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const inRange = (x: unknown, max: number): x is number => typeof x === "number" && Number.isFinite(x) && x > 0 && x <= max;
const r2 = (n: number) => Math.round(n * 100) / 100;

const MASS: readonly string[] = ["g", "kg"];
const VOLUME: readonly string[] = ["ml", "l"];

/** A liquid in ml against a KPDN pack sold by weight (cooking oil is "1kg"),
 *  or the other way round: count 1 ml as 1 g. Close enough for oil and milk,
 *  and better than leaving the line without a price. */
function matchPackKind(quantity: number, unit: Unit, packUnit: Unit | null): { quantity: number; unit: Unit } {
  const toBase = (u: string) => (u === "kg" || u === "l" ? 1000 : 1);
  if (packUnit && VOLUME.includes(unit) && MASS.includes(packUnit)) return { quantity: quantity * toBase(unit), unit: "g" };
  if (packUnit && MASS.includes(unit) && VOLUME.includes(packUnit)) return { quantity: quantity * toBase(unit), unit: "ml" };
  return { quantity, unit };
}

function cleanLine(x: unknown, refs: Map<string, MarketRef>): ScannedLine | null {
  if (!x || typeof x !== "object") return null;
  const l = x as Record<string, unknown>;
  const name = text(l.name);
  if (!name || !inRange(l.quantity, 100_000) || !isUnit(l.unit)) return null;
  const estimate =
    inRange(l.est_pack_price_rm, MAX_PRICE) && inRange(l.est_pack_size, 100_000) && isUnit(l.est_pack_unit)
      ? { price: r2(l.est_pack_price_rm), packSize: l.est_pack_size, packUnit: l.est_pack_unit }
      : null;
  const ref = typeof l.market_group === "string" ? refs.get(l.market_group) : undefined;
  const { quantity, unit } = matchPackKind(l.quantity, l.unit, ref?.packUnit ?? estimate?.packUnit ?? null);
  return { name, quantity: Math.round(quantity * 100) / 100, unit, marketGroup: ref?.group ?? null, estimate };
}

function cleanItems(raw: unknown, groups: Map<string, MarketRef>): ScannedItem[] | null {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { items?: unknown }).items)) return null;
  const out: ScannedItem[] = [];
  const seen = new Set<string>();
  for (const x of (raw as { items: unknown[] }).items) {
    if (!x || typeof x !== "object") continue;
    const i = x as Record<string, unknown>;
    const name = text(i.name);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const lines = (Array.isArray(i.ingredients) ? i.ingredients : [])
      .map((l) => cleanLine(l, groups))
      .filter((l): l is ScannedLine => l !== null)
      .slice(0, MAX_LINES);
    out.push({
      name,
      category: (CATEGORIES as readonly string[]).includes(i.category as string) ? (i.category as Category) : "other",
      sellingPrice: inRange(i.selling_price_rm, MAX_PRICE) ? r2(i.selling_price_rm) : null,
      lines,
    });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

function parseJson(s: string): unknown {
  const cleaned = s.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  for (const c of [cleaned, cleaned.slice(cleaned.indexOf("{"), cleaned.lastIndexOf("}") + 1)]) {
    try {
      return JSON.parse(c);
    } catch {
      // try the next candidate
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Gemini, model by model
// ---------------------------------------------------------------------------

class ScanError extends Error {
  constructor(
    readonly code: MenuScanErrorCode,
    readonly reason: string,
    /** "model": try the next model; "stop": the key or request is the problem. */
    readonly next: "model" | "stop",
  ) {
    super(reason);
  }
}

async function callGemini(model: string, apiKey: string, baseUrl: string, prompt: string, file: { mime: string; data: string }, timeoutMs: number) {
  const signal = AbortSignal.timeout(timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ inlineData: { mimeType: file.mime, data: file.data } }, { text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA },
      }),
      signal,
    });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "TimeoutError" || name === "AbortError" || signal.aborted) throw new ScanError("timeout", "timeout", "model");
    throw new ScanError("network", `network error (${name ?? "unknown"})`, "model");
  }
  if (!res.ok) {
    await res.text().catch(() => "");
    const s = res.status;
    if (s === 429) throw new ScanError("rate_limit", "HTTP 429", "model");
    if (s === 402 || s === 404 || s >= 500) throw new ScanError("provider_error", `HTTP ${s}`, "model");
    throw new ScanError("provider_error", `HTTP ${s}`, "stop");
  }
  const data = await res.json().catch(() => null);
  const parts: unknown = data?.candidates?.[0]?.content?.parts;
  const out = Array.isArray(parts) ? parts.map((p: { text?: unknown }) => (typeof p?.text === "string" ? p.text : "")).join("") : "";
  const parsed = out ? parseJson(out) : null;
  if (!parsed) throw new ScanError("bad_response", "unreadable or empty answer", "model");
  return parsed;
}

/** "gemini-3.1-flash-lite" -> "Gemini 3.1 Flash Lite". */
const displayName = (model: string) =>
  ["Gemini", ...model.replace(/^models\//, "").replace(/^gemini-/i, "").split("-").filter(Boolean).map((w) => (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)))].join(" ");

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  const apiKey = env("GEMINI_API_KEY");
  if (!apiKey) return fail("missing_key", "Menu reading needs GEMINI_API_KEY on the server.", 503);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("bad_request", "Invalid upload.", 400);
  }
  const file = form.get("file");
  const language = form.get("language") === "ms" ? "ms" : "en";
  if (!(file instanceof File) || file.size === 0) return fail("bad_request", "No file was uploaded.", 400);
  if (file.size > MENU_SCAN_MAX_BYTES) return fail("too_large", "The file is larger than 4 MB.", 413);
  if (!MENU_SCAN_TYPES.includes(file.type)) return fail("unsupported", "Upload a PDF or a photo (JPEG, PNG, WebP or HEIC).", 415);

  const { refs } = loadMarketRefs();
  const groups = new Map(refs.map((r) => [r.group, r]));
  const prompt = buildPrompt(language, refs);
  const payload = { mime: file.type, data: Buffer.from(await file.arrayBuffer()).toString("base64") };

  const raw = env("GEMINI_MODELS") || env("GEMINI_MODEL") || GEMINI_DEFAULT_MODELS;
  const models = [...new Set(raw.split(",").map((m) => m.trim()).filter(Boolean))];
  const baseUrl = (env("GEMINI_BASE_URL") || GEMINI_BASE_URL).replace(/\/+$/, "");

  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const errors: ScanError[] = [];
  for (const model of models) {
    const left = deadline - Date.now();
    if (left < MIN_ATTEMPT_MS) break;
    try {
      const items = cleanItems(await callGemini(model, apiKey, baseUrl, prompt, payload, Math.min(MODEL_TIMEOUT_MS, left)), groups);
      if (!items) throw new ScanError("bad_response", "answer not in the expected shape", "model");
      if (items.length === 0) return fail("no_items", "No menu items could be read from this file.", 422);
      return reply({ ok: true, items, modelName: displayName(model) });
    } catch (err) {
      const e = err instanceof ScanError ? err : new ScanError("provider_error", "unexpected error", "model");
      console.warn(`Menu scan: Gemini ${model} failed: ${e.reason}`);
      errors.push(e);
      if (e.next === "stop") break;
    }
  }

  const codes = errors.map((e) => e.code);
  const code: MenuScanErrorCode = codes.includes("rate_limit")
    ? "rate_limit"
    : codes.length === 0 || codes.every((c) => c === "timeout")
      ? "timeout"
      : (codes.at(-1) ?? "provider_error");
  const status = code === "rate_limit" ? 429 : code === "timeout" ? 504 : 502;
  return fail(code, "The menu could not be read. Please try again.", status);
}
