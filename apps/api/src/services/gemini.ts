// OWNER: Jaivin (apps/api). Layer 3 cloud Gemini Flash client.
// Key (GEMINI_API_KEY) and model id (GEMINI_MODEL) come ONLY from env — never hard-coded, never sent to browsers.
import { GoogleGenAI } from '@google/genai';
import type { DaySummary, Envelope, SafetyContext, ShopMemory } from '@vyapaar/core';
import { getConfig } from './env';
import { advicePrompt, buildParseSystemPrompt, buildParseUserPrompt, type AdviceContext, type ReorderHint } from './prompts';
import { fallbackChatEnvelope, getEnvelopeJsonSchema, validateAiEnvelope } from './validation';

export const FRIENDLY_ADVICE_FALLBACK =
  'Abhi thoda busy hoon bhai, jawab nahi de pa raha. Thodi der me phir puchh lena — tab tak entry bolke save kar sakte ho!';

export function isGeminiConfigured(): boolean {
  const cfg = getConfig();
  return Boolean(cfg.geminiApiKey && cfg.geminiModel);
}

function getClient(apiKey: string, timeoutMs: number): GoogleGenAI {
  // Gemini API enforces a minimum 10s server-side deadline when httpOptions.timeout is set.
  return new GoogleGenAI({ apiKey, httpOptions: { timeout: Math.max(timeoutMs, 10_000) } });
}

export interface GeminiParseOptions {
  reorderList?: ReorderHint[];
  safetyCtx?: SafetyContext;
  timeoutMs?: number;
}

export type GeminiParseOutcome =
  | { ok: true; envelope: Envelope; latencyMs: number }
  | { ok: false; reason: 'unconfigured' | 'timeout' | 'api_error' | 'invalid_json' | 'invalid_schema'; error: string; latencyMs: number };

export async function geminiParseDetailed(
  text: string,
  memory: ShopMemory,
  opts: GeminiParseOptions = {},
): Promise<GeminiParseOutcome> {
  const cfg = getConfig();
  const timeoutMs = opts.timeoutMs ?? cfg.geminiTimeoutMs;
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round(performance.now() - t0));

  if (!cfg.geminiApiKey || !cfg.geminiModel) {
    return {
      ok: false,
      reason: 'unconfigured',
      error: 'GEMINI_API_KEY or GEMINI_MODEL is not configured',
      latencyMs: elapsed(),
    };
  }

  try {
    const ai = getClient(cfg.geminiApiKey, timeoutMs);
    const res = await ai.models.generateContent({
      model: cfg.geminiModel,
      contents: buildParseUserPrompt(text),
      config: {
        systemInstruction: buildParseSystemPrompt(memory, opts.reorderList),
        responseMimeType: 'application/json',
        responseJsonSchema: getEnvelopeJsonSchema(),
        temperature: 0,
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });

    const raw = res.text ?? '';
    if (!raw.trim()) {
      return { ok: false, reason: 'invalid_json', error: 'Gemini returned empty text', latencyMs: elapsed() };
    }

    const validated = validateAiEnvelope(raw, text, memory, 'L3', opts.safetyCtx);
    if (!validated.ok) {
      return { ok: false, reason: validated.reason, error: validated.error, latencyMs: elapsed() };
    }

    return { ok: true, envelope: validated.envelope, latencyMs: elapsed() };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const isTimeout = name === 'TimeoutError' || name === 'AbortError';
    console.error(`[gemini] parse failed (${isTimeout ? 'timeout' : 'api_error'})`);
    return {
      ok: false,
      reason: isTimeout ? 'timeout' : 'api_error',
      error: err instanceof Error ? err.message : 'Gemini call failed',
      latencyMs: elapsed(),
    };
  }
}

/** Existing signature kept for routes/parse-l3.ts callers. */
export async function geminiParse(text: string, memory: ShopMemory, opts: GeminiParseOptions = {}): Promise<Envelope> {
  const result = await geminiParseDetailed(text, memory, opts);
  if (result.ok) return result.envelope;
  return fallbackChatEnvelope(text, 'L3');
}

export interface GeminiAdviceOutcome {
  ok: boolean;
  answer: string;
  latencyMs: number;
  fallbackReason?: 'unconfigured' | 'timeout' | 'api_error';
}

export async function geminiAdviceDetailed(
  question: string,
  context?: AdviceContext | DaySummary,
  timeoutMsOverride?: number,
): Promise<GeminiAdviceOutcome> {
  const cfg = getConfig();
  const timeoutMs = timeoutMsOverride ?? cfg.geminiTimeoutMs;
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round(performance.now() - t0));

  if (!cfg.geminiApiKey || !cfg.geminiModel) {
    return {
      ok: false,
      answer: FRIENDLY_ADVICE_FALLBACK,
      latencyMs: elapsed(),
      fallbackReason: 'unconfigured',
    };
  }

  try {
    const ai = getClient(cfg.geminiApiKey, timeoutMs);
    const res = await ai.models.generateContent({
      model: cfg.geminiModel,
      contents: advicePrompt(question, context),
      config: {
        temperature: 0.4,
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });
    const answer = (res.text ?? '').trim();
    if (!answer) {
      return { ok: false, answer: FRIENDLY_ADVICE_FALLBACK, latencyMs: elapsed(), fallbackReason: 'api_error' };
    }
    return { ok: true, answer, latencyMs: elapsed() };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const isTimeout = name === 'TimeoutError' || name === 'AbortError';
    console.error(`[gemini] advice failed (${isTimeout ? 'timeout' : 'api_error'})`);
    return {
      ok: false,
      answer: FRIENDLY_ADVICE_FALLBACK,
      latencyMs: elapsed(),
      fallbackReason: isTimeout ? 'timeout' : 'api_error',
    };
  }
}

/** Existing signature kept for routes/advice.ts callers. */
export async function geminiAdvice(question: string, summary?: DaySummary | AdviceContext): Promise<string> {
  const result = await geminiAdviceDetailed(question, summary);
  return result.answer;
}
