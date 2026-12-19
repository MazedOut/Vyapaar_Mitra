// OWNER: Jaivin (apps/api). Gemini Flash Vision bill OCR service + Zod validation (1 retry) + fuzzy matching + >5% price alert.
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  matchItem,
  matchSupplier,
  toBaseQty,
  type ItemRef,
  type PartyRef,
  type ShopMemory,
} from '@vyapaar/core';
import { getConfig } from './env';

export const BLURRY_MESSAGE = 'Photo saaf nahi hai, dobara lo';
export const NO_KEY_MESSAGE =
  'Bill scan ke liye Gemini API key set nahi hai (.env me GEMINI_API_KEY aur GEMINI_MODEL dalo).';
export const MIN_CONFIDENCE = 0.45;
export const PRICE_ALERT_THRESHOLD_PCT = 5;

export const BillScanItemSchema = z.object({
  name: z.string().trim().min(1),
  qty: z.number().positive(),
  unit: z.string().trim().min(1),
  rate: z.number().nonnegative(),
  amount: z.number().nonnegative(),
});
export type BillScanItem = z.infer<typeof BillScanItemSchema>;

export const BillScanResultSchema = z.object({
  supplier_name: z.string().trim().min(1),
  bill_date: z.string().trim(),
  items: z.array(BillScanItemSchema).min(1),
  total: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
});
export type BillScanResult = z.infer<typeof BillScanResultSchema>;

// Permissive shape used only to detect blurry / unreadable responses before strict validation.
const RawBlurryCheckSchema = z.object({
  confidence: z.number().min(0).max(1).optional(),
  items: z.array(z.unknown()).optional(),
  blurry: z.boolean().optional(),
});

export interface MatchedBillItem extends BillScanItem {
  matchedItem: ItemRef;
  isNew: boolean;
  /** matched by a word this shop taught us (2 identical fixes): the review table shows "Sikh liya ✓" */
  learned?: boolean;
  baseUnit?: string;
  baseUnitRate?: number;
  previousBuyPrice?: number;
  priceChangePct?: number;
  priceAlert: boolean;
}

export interface EnrichedBillScan {
  supplier: PartyRef & { learned?: unknown };
  supplier_name: string;
  bill_date: string;
  items: MatchedBillItem[];
  total: number;
  confidence: number;
  priceAlerts: { itemName: string; previousBuyPrice: number; newBuyPrice: number; unit: string; changePct: number }[];
}

export type VisionCallOutcome =
  | { ok: true; text: string }
  | { ok: false; reason: 'unconfigured' | 'timeout' | 'api_error'; error: string };

export type VisionCaller = (args: {
  imageBase64: string;
  mimeType: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
}) => Promise<VisionCallOutcome>;

export type BillScanOutcome =
  | { ok: true; data: BillScanResult; attempts: number; latencyMs: number }
  | {
      ok: false;
      code: 'GEMINI_NOT_CONFIGURED' | 'BLURRY_IMAGE' | 'INVALID_OCR_OUTPUT' | 'TIMEOUT' | 'API_ERROR';
      message: string;
      details?: string;
      attempts: number;
      latencyMs: number;
    };

let cachedBillJsonSchema: Record<string, unknown> | undefined;

export function getBillScanJsonSchema(): Record<string, unknown> {
  if (!cachedBillJsonSchema) {
    cachedBillJsonSchema = z.toJSONSchema(BillScanResultSchema) as Record<string, unknown>;
  }
  return cachedBillJsonSchema;
}

function stripJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

const BASE_BILL_PROMPT = `You are a kirana store bill/invoice reader (OCR) for Vyapaar Mitra.
Read this Indian wholesale/distributor bill photo (printed or handwritten; English, Hindi Devanagari, or Gujarati).
Return ONLY one strict JSON object matching this exact structure:
{
  "supplier_name": "string",
  "bill_date": "YYYY-MM-DD (or empty string if unreadable)",
  "items": [
    { "name": "string", "qty": number, "unit": "kg|g|l|ml|pc|pkt|peti|bori|dozen", "rate": number, "amount": number }
  ],
  "total": number,
  "confidence": number (0 to 1)
}

Rules:
1. Convert all Hindi/Gujarati digits to standard 0-9 numbers. Keep all prices/amounts/totals as numeric rupees (no ₹ symbol, no commas).
2. Normalize units to one of: kg, g, l, ml, pc, pkt, peti, bori, dozen.
3. For each line item, ensure rate is unit rate and amount is line total (qty * rate when clearly readable).
4. If the photo is blurry, dark, cut off, unreadable, or NOT a bill, set "confidence" below 0.3 (and leave unreadable items out).
5. Return JSON only — no markdown fences, no commentary.`;

function retryBillPrompt(previousError: string): string {
  return `${BASE_BILL_PROMPT}

Your previous response was invalid (${previousError}).
Fix it and return ONLY valid JSON matching the exact schema with numeric qty, rate, amount, total, and confidence between 0 and 1.`;
}

export async function defaultGeminiVisionCall(args: {
  imageBase64: string;
  mimeType: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
}): Promise<VisionCallOutcome> {
  const cfg = getConfig();
  if (!cfg.geminiApiKey || !cfg.geminiModel) {
    return { ok: false, reason: 'unconfigured', error: 'GEMINI_API_KEY or GEMINI_MODEL missing' };
  }
  const timeoutMs = Math.max(cfg.geminiTimeoutMs, 20_000);
  try {
    const ai = new GoogleGenAI({ apiKey: cfg.geminiApiKey, httpOptions: { timeout: timeoutMs } });
    const res = await ai.models.generateContent({
      model: cfg.geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: args.mimeType, data: args.imageBase64 } },
            { text: args.prompt },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: args.jsonSchema,
        temperature: 0,
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });
    return { ok: true, text: res.text ?? '' };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const isTimeout = name === 'TimeoutError' || name === 'AbortError';
    console.error(`[gemini] scan-bill failed (${isTimeout ? 'timeout' : 'api_error'})`);
    return {
      ok: false,
      reason: isTimeout ? 'timeout' : 'api_error',
      error: err instanceof Error ? err.message : 'Gemini vision call failed',
    };
  }
}

/** Validates raw model text with Zod. Detects blurry/empty bills cleanly. */
export function validateBillScanJson(
  rawText: string,
):
  | { ok: true; data: BillScanResult }
  | { ok: false; kind: 'blurry'; error: string }
  | { ok: false; kind: 'invalid'; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFences(rawText));
  } catch (err) {
    return { ok: false, kind: 'invalid', error: err instanceof Error ? err.message : 'Invalid JSON' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, kind: 'invalid', error: 'Response must be a JSON object' };
  }

  // Detect explicit blurry / unreadable response before failing on min(1) items.
  const blurryCheck = RawBlurryCheckSchema.safeParse(parsed);
  if (blurryCheck.success) {
    const b = blurryCheck.data;
    if (b.blurry === true) {
      return { ok: false, kind: 'blurry', error: 'Model flagged image as blurry' };
    }
    if (typeof b.confidence === 'number' && b.confidence < MIN_CONFIDENCE) {
      return { ok: false, kind: 'blurry', error: `Low confidence (${b.confidence})` };
    }
    if (Array.isArray(b.items) && b.items.length === 0) {
      return { ok: false, kind: 'blurry', error: 'No readable line items found' };
    }
  }

  const strict = BillScanResultSchema.safeParse(parsed);
  if (!strict.success) {
    return {
      ok: false,
      kind: 'invalid',
      error: strict.error.issues.map(i => `${i.path.join('.') || 'root'}: ${i.message}`).join('; '),
    };
  }

  if (strict.data.confidence < MIN_CONFIDENCE) {
    return { ok: false, kind: 'blurry', error: `Low confidence (${strict.data.confidence})` };
  }

  return { ok: true, data: strict.data };
}

/** Sends image to Gemini Flash vision, validates with Zod, and retries ONCE if invalid JSON/schema. */
export async function scanBillImage(
  input: { imageBase64: string; mimeType: string },
  visionCaller: VisionCaller = defaultGeminiVisionCall,
): Promise<BillScanOutcome> {
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round(performance.now() - t0));
  const jsonSchema = getBillScanJsonSchema();

  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt = attempt === 1 ? BASE_BILL_PROMPT : retryBillPrompt(lastError);
    const call = await visionCaller({
      imageBase64: input.imageBase64,
      mimeType: input.mimeType,
      prompt,
      jsonSchema,
    });

    if (!call.ok) {
      if (call.reason === 'unconfigured') {
        return {
          ok: false,
          code: 'GEMINI_NOT_CONFIGURED',
          message: NO_KEY_MESSAGE,
          details: call.error,
          attempts: attempt,
          latencyMs: elapsed(),
        };
      }
      if (call.reason === 'timeout') {
        return {
          ok: false,
          code: 'TIMEOUT',
          message: 'Server slow hai ya internet weak hai. Dobara try karo.',
          details: call.error,
          attempts: attempt,
          latencyMs: elapsed(),
        };
      }
      return {
        ok: false,
        code: 'API_ERROR',
        message: 'Bill read karne me dikkat aayi. Internet check karke dobara try karo.',
        details: call.error,
        attempts: attempt,
        latencyMs: elapsed(),
      };
    }

    const validated = validateBillScanJson(call.text);
    if (validated.ok) {
      return { ok: true, data: validated.data, attempts: attempt, latencyMs: elapsed() };
    }

    if (validated.kind === 'blurry') {
      return {
        ok: false,
        code: 'BLURRY_IMAGE',
        message: BLURRY_MESSAGE,
        details: validated.error,
        attempts: attempt,
        latencyMs: elapsed(),
      };
    }

    lastError = validated.error;
  }

  return {
    ok: false,
    code: 'INVALID_OCR_OUTPUT',
    message: BLURRY_MESSAGE,
    details: lastError,
    attempts: 2,
    latencyMs: elapsed(),
  };
}

/** Normalizes a line unit rate to the item's base unit when convertible (e.g. 1 bori = 50 kg). */
export function normalizeBuyRate(rate: number, lineUnit: string, baseUnit?: string): number {
  if (!baseUnit || lineUnit.toLowerCase() === baseUnit.toLowerCase()) return round2(rate);
  const perUnit = toBaseQty(1, lineUnit.toLowerCase(), baseUnit.toLowerCase());
  if (!perUnit || perUnit <= 0) return round2(rate);
  return round2(rate / perUnit);
}

/** Matches supplier + line items with @vyapaar/core matchSupplier()/matchItem() and flags >5% buy price rises. */
export function enrichBillWithMatches(
  ocr: BillScanResult,
  memory: ShopMemory,
  lastPrices: Record<string, number>,
): EnrichedBillScan {
  const supplier = matchSupplier(ocr.supplier_name, memory);
  const priceAlerts: EnrichedBillScan['priceAlerts'] = [];

  const items: MatchedBillItem[] = ocr.items.map(line => {
    const matched = matchItem(line.name, memory);
    const isNew = Boolean(matched.isNew || !matched.id);
    const baseUnit = matched.unit ?? line.unit;
    const baseUnitRate = normalizeBuyRate(line.rate, line.unit, matched.unit);

    const prevFromSnapshot = matched.id
      ? lastPrices[matched.id]
      : lastPrices[line.name.trim().toLowerCase()];
    const previousBuyPrice =
      prevFromSnapshot !== undefined
        ? prevFromSnapshot
        : matched.buyPrice !== undefined
          ? matched.buyPrice
          : undefined;

    let priceChangePct: number | undefined;
    let priceAlert = false;
    if (previousBuyPrice !== undefined && previousBuyPrice > 0 && baseUnitRate > 0) {
      priceChangePct = Math.round(((baseUnitRate - previousBuyPrice) / previousBuyPrice) * 1000) / 10;
      if (priceChangePct > PRICE_ALERT_THRESHOLD_PCT) {
        priceAlert = true;
        priceAlerts.push({
          itemName: matched.name,
          previousBuyPrice,
          newBuyPrice: baseUnitRate,
          unit: baseUnit,
          changePct: priceChangePct,
        });
      }
    }

    return {
      ...line,
      matchedItem: {
        ...(matched.id ? { id: matched.id } : {}),
        name: matched.name,
        isNew,
        score: matched.score,
        heard: matched.heard,
      },
      isNew,
      ...(matched.learned ? { learned: true } : {}),
      baseUnit,
      baseUnitRate,
      previousBuyPrice,
      priceChangePct,
      priceAlert,
    };
  });

  return {
    supplier,
    supplier_name: ocr.supplier_name,
    bill_date: ocr.bill_date,
    items,
    total: ocr.total,
    confidence: ocr.confidence,
    priceAlerts,
  };
}

/** Accepts either raw base64 or a data URL ("data:image/jpeg;base64,..."). */
export function parseImageInput(
  image: string,
  mimeTypeHint?: string,
): { ok: true; base64: string; mimeType: string } | { ok: false; message: string } {
  const trimmed = image.trim();
  if (!trimmed) return { ok: false, message: 'Bill photo nahi mili. Dobara try karo.' };

  const dataUrl = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s.exec(trimmed);
  if (dataUrl) {
    const base64 = dataUrl[2].replace(/\s+/g, '');
    if (!base64) return { ok: false, message: 'Photo data khali hai. Dobara lo.' };
    return { ok: true, base64, mimeType: dataUrl[1].toLowerCase() };
  }

  const mimeType = (mimeTypeHint ?? 'image/jpeg').trim().toLowerCase();
  if (!mimeType.startsWith('image/')) {
    return { ok: false, message: 'Sirf image file (JPEG/PNG/WebP) allowed hai.' };
  }
  const base64 = trimmed.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(base64) || base64.length < 32) {
    return { ok: false, message: 'Photo saaf ya valid nahi hai. Dobara lo.' };
  }
  return { ok: true, base64, mimeType };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
