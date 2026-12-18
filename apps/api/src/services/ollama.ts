// OWNER: Jaivin (apps/api). Layer 2 local Gemma client via Ollama (/api/chat).
// Never throws unhandled errors: returns a structured result so Layer 3 can take over seamlessly.
import type { Envelope, SafetyContext, ShopMemory } from '@vyapaar/core';
import { getConfig } from './env';
import { buildParseSystemPrompt, buildParseUserPrompt, type ReorderHint } from './prompts';
import { getEnvelopeJsonSchema, validateAiEnvelope } from './validation';

export type OllamaParseResult =
  | { ok: true; envelope: Envelope; latencyMs: number; model: string }
  | {
      ok: false;
      reason: 'unconfigured' | 'unavailable' | 'timeout' | 'http_error' | 'invalid_json' | 'invalid_schema' | 'low_confidence';
      error: string;
      latencyMs: number;
      model: string;
    };

export interface OllamaOptions {
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
  reorderList?: ReorderHint[];
  safetyCtx?: SafetyContext;
  fetchImpl?: typeof fetch;
}

function isAllowedOllamaUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

async function callOllamaChat(
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<Response> {
  return fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function ollamaParse(
  text: string,
  memory: ShopMemory,
  opts: OllamaOptions = {},
): Promise<OllamaParseResult> {
  const cfg = getConfig();
  const baseUrl = (opts.baseUrl ?? cfg.ollamaUrl).replace(/\/+$/, '');
  const model = opts.model ?? cfg.ollamaModel;
  const timeoutMs = opts.timeoutMs ?? cfg.ollamaTimeoutMs;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round(performance.now() - t0));

  if (!baseUrl || !isAllowedOllamaUrl(baseUrl)) {
    return { ok: false, reason: 'unconfigured', error: 'Invalid OLLAMA_URL', latencyMs: elapsed(), model };
  }

  const endpoint = `${baseUrl}/api/chat`;
  const messages = [
    { role: 'system', content: buildParseSystemPrompt(memory, opts.reorderList) },
    { role: 'user', content: buildParseUserPrompt(text) },
  ];

  try {
    let res = await callOllamaChat(
      endpoint,
      { model, messages, stream: false, options: { temperature: 0 }, format: getEnvelopeJsonSchema() },
      timeoutMs,
      fetchImpl,
    );

    // Some older Ollama builds reject complex draft-2020-12 oneOf schemas; retry once with plain JSON mode.
    if (res.status === 400) {
      res = await callOllamaChat(
        endpoint,
        { model, messages, stream: false, options: { temperature: 0 }, format: 'json' },
        timeoutMs,
        fetchImpl,
      );
    }

    if (!res.ok) {
      return { ok: false, reason: 'http_error', error: `Ollama HTTP ${res.status}`, latencyMs: elapsed(), model };
    }

    const payload = (await res.json()) as { message?: { content?: string }; response?: string };
    const content = payload?.message?.content ?? payload?.response ?? '';
    if (typeof content !== 'string' || !content.trim()) {
      return { ok: false, reason: 'invalid_json', error: 'Ollama returned empty content', latencyMs: elapsed(), model };
    }

    const validated = validateAiEnvelope(content, text, memory, 'L2', opts.safetyCtx);
    if (!validated.ok) {
      return { ok: false, reason: validated.reason, error: validated.error, latencyMs: elapsed(), model };
    }

    if (validated.envelope.action.intent !== 'chat' && validated.envelope.confidence < 0.8) {
      return {
        ok: false,
        reason: 'low_confidence',
        error: `Confidence ${validated.envelope.confidence} below threshold`,
        latencyMs: elapsed(),
        model,
      };
    }

    return { ok: true, envelope: validated.envelope, latencyMs: elapsed(), model };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const isTimeout = name === 'TimeoutError' || name === 'AbortError';
    return {
      ok: false,
      reason: isTimeout ? 'timeout' : 'unavailable',
      error: err instanceof Error ? err.message : 'Ollama unreachable',
      latencyMs: elapsed(),
      model,
    };
  }
}

export async function checkOllamaHealth(timeoutMs = 1500): Promise<{ reachable: boolean; url: string; model: string }> {
  const cfg = getConfig();
  if (!isAllowedOllamaUrl(cfg.ollamaUrl)) {
    return { reachable: false, url: cfg.ollamaUrl, model: cfg.ollamaModel };
  }
  try {
    const res = await fetch(`${cfg.ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(timeoutMs) });
    return { reachable: res.ok, url: cfg.ollamaUrl, model: cfg.ollamaModel };
  } catch {
    return { reachable: false, url: cfg.ollamaUrl, model: cfg.ollamaModel };
  }
}
