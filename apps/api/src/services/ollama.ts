// OWNER: Jaivin (apps/api). Layer 2 local Gemma client via Ollama (/api/chat).
// Never throws unhandled errors: returns a structured result so Layer 3 can take over seamlessly.
import { fold, normalize, toBaseQty, type Envelope, type SafetyContext, type ShopMemory } from '@vyapaar/core';
import { getConfig } from './env';
import { buildL2SystemPrompt, buildParseUserPrompt, L2_FORMAT, type ReorderHint } from './prompts';
import { validateAiEnvelope } from './validation';

/** L2 never holds a sentence up longer than this; past it Gemini (L3) takes over. */
export const L2_MAX_MS = 4000;
const KEEP_ALIVE = '30m';

export type OllamaParseResult =
  | { ok: true; envelope: Envelope; latencyMs: number; model: string }
  | {
      ok: false;
      reason: 'unconfigured' | 'unavailable' | 'timeout' | 'http_error' | 'invalid_json' | 'invalid_schema' | 'low_confidence' | 'ungrounded_amount';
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
  const timeoutMs = Math.min(opts.timeoutMs ?? cfg.ollamaTimeoutMs, L2_MAX_MS);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const t0 = performance.now();
  const elapsed = () => Math.max(0, Math.round(performance.now() - t0));

  if (!baseUrl || !isAllowedOllamaUrl(baseUrl)) {
    return { ok: false, reason: 'unconfigured', error: 'Invalid OLLAMA_URL', latencyMs: elapsed(), model };
  }

  const endpoint = `${baseUrl}/api/chat`;
  const messages = [
    { role: 'system', content: buildL2SystemPrompt(memory, opts.reorderList) },
    { role: 'user', content: buildParseUserPrompt(text) },
  ];
  // A cold model takes longer to load than L2 may wait, and an aborted request drops the load: load it in the
  // background (once, kept for KEEP_ALIVE) so the next sentences find it ready.
  if (!opts.fetchImpl) warmOllama(baseUrl, model);

  try {
    // Constrained output (Ollama structured outputs): Gemma can only produce L2_FORMAT's shape; code still
    // validates every field, id and safety rule (validateAiEnvelope) before anything is used.
    const res = await callOllamaChat(
      endpoint,
      { model, messages, stream: false, keep_alive: KEEP_ALIVE, options: { temperature: 0, num_predict: 200 }, format: L2_FORMAT },
      timeoutMs,
      fetchImpl,
    );

    if (!res.ok) {
      return { ok: false, reason: 'http_error', error: `Ollama HTTP ${res.status}`, latencyMs: elapsed(), model };
    }

    const payload = (await res.json()) as { message?: { content?: string }; response?: string };
    const content = payload?.message?.content ?? payload?.response ?? '';
    if (typeof content !== 'string' || !content.trim()) {
      return { ok: false, reason: 'invalid_json', error: 'Ollama returned empty content', latencyMs: elapsed(), model };
    }

    let coerced: string;
    try {
      coerced = JSON.stringify(coerceL2(JSON.parse(stripFences(content)), text));
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Invalid JSON';
      console.warn(`[ollama] invalid_json: ${error}`);
      return { ok: false, reason: 'invalid_json', error, latencyMs: elapsed(), model };
    }
    const validated = validateAiEnvelope(coerced, text, memory, 'L2', opts.safetyCtx);
    if (!validated.ok) {
      // the exact fields that failed (paths + messages, no shop data), so the prompt/format can be tightened
      console.warn(`[ollama] ${validated.reason}: ${validated.error}`);
      return { ok: false, reason: validated.reason, error: validated.error, latencyMs: elapsed(), model };
    }
    // Money moves from customers to the shop and from the shop to suppliers. The other way round (a refund) is rare
    // and is where a small model mixes up "ne"/"ko": that is Gemini's call, not Gemma's.
    const va = validated.envelope.action;
    if ((va.intent === 'payment_in' || va.intent === 'payment_out') && va.party.id) {
      const type = memory.parties.find(p => p.id === va.party.id)?.type;
      if ((va.intent === 'payment_in' && type === 'supplier') || (va.intent === 'payment_out' && type === 'customer')) {
        console.warn(`[ollama] low_confidence: ${va.intent} with a ${type}`);
        return { ok: false, reason: 'low_confidence', error: `${va.intent} with a ${type}`, latencyMs: elapsed(), model };
      }
    }
    const ungrounded = groundingProblem(validated.envelope, text, memory);
    if (ungrounded) {
      console.warn(`[ollama] ungrounded_amount: ${ungrounded}`);
      return { ok: false, reason: 'ungrounded_amount', error: ungrounded, latencyMs: elapsed(), model };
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

// ---------------------------------------------------------------- L2 helpers

const stripFences = (raw: string) => {
  const t = raw.trim();
  const m = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  return m ? m[1].trim() : t;
};

let warmUntil = 0;
/** Load the model in the background and keep it loaded (no abort: a cut-short load is wasted). */
export function warmOllama(baseUrl = getConfig().ollamaUrl.replace(/\/+$/, ''), model = getConfig().ollamaModel): void {
  if (Date.now() < warmUntil || !isAllowedOllamaUrl(baseUrl)) return;
  warmUntil = Date.now() + 60_000;                       // one warm-up at a time
  fetch(`${baseUrl}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, keep_alive: KEEP_ALIVE }),
    signal: AbortSignal.timeout(120_000),
  })
    .then(r => { warmUntil = r.ok ? Date.now() + 25 * 60_000 : 0; })
    .catch(() => { warmUntil = Date.now() + 30_000; });  // Ollama not running: try again later, quietly
}

const NUMERIC = new Set(['amount', 'total', 'price', 'limit', 'qty', 'unitPrice', 'confidence']);
const num = (v: unknown) => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v.replace(/[₹,\s]/g, ''))) ? Number(v.replace(/[₹,\s]/g, '')) : v);
const ref = (v: unknown) => (typeof v === 'string' ? { name: v } : v);

/**
 * Small, safe repairs of what a 4B model gets slightly wrong, before strict validation (which still decides):
 * string numbers ("300", "₹1,200"), the action given flat or with fields beside it instead of inside it,
 * a name given as a string, missing optional fields (items, splits, chat text, period), method case.
 * Nothing is guessed: a missing amount is taken only from the same output's total/splits.
 */
export function coerceL2(raw: unknown, text: string): Record<string, unknown> {
  const o = (raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {}) as Record<string, any>;
  let a: Record<string, any> = o.action && typeof o.action === 'object' ? { ...o.action } : {};
  if (!o.action && typeof o.intent === 'string') a = { ...o };                       // flat output
  for (const k of ['party', 'item', 'items', 'total', 'amount', 'price', 'unit', 'splits', 'limit', 'period', 'text'])
    if (a[k] === undefined && o[k] !== undefined) a[k] = o[k];                      // fields beside "action"
  const fix = (x: any): any => {
    if (Array.isArray(x)) return x.map(fix);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, NUMERIC.has(k) ? num(v) : fix(v)]));
    return x;
  };
  a = fix(a);
  if (a.party !== undefined) a.party = ref(a.party);
  if (a.item !== undefined) a.item = ref(a.item);
  if (Array.isArray(a.items)) a.items = a.items.map((l: any) => ({ ...l, item: ref(l?.item ?? l?.name), qty: num(l?.qty ?? 1), unit: l?.unit ?? 'pc' }));
  if (Array.isArray(a.splits)) a.splits = a.splits.map((x: any) => ({ ...x, method: String(x?.method ?? '').toLowerCase(), amount: num(x?.amount) }));
  const splitSum = Array.isArray(a.splits) ? a.splits.reduce((t: number, x: any) => t + (typeof x.amount === 'number' ? x.amount : 0), 0) : 0;
  switch (a.intent) {
    case 'sale': case 'purchase': case 'order_draft':
      a.items ??= [];
      if (a.intent !== 'order_draft' && a.total === undefined) a.total = a.items.reduce((t: number, l: any) => t + (typeof l.amount === 'number' ? l.amount : 0), 0) || splitSum;
      break;
    case 'payment_in': case 'payment_out':
      if (a.amount === undefined) a.amount = typeof a.total === 'number' && a.total > 0 ? a.total : splitSum || undefined;
      delete a.total; delete a.items;
      break;
    case 'query_summary': a.period ??= 'today'; break;
    case 'chat': if (typeof a.text !== 'string' || !a.text.trim()) a.text = text; break;
  }
  const confidence = num(o.confidence ?? a.confidence);
  delete a.confidence;
  return { action: a, confidence: typeof confidence === 'number' ? confidence : 0.5, ...(typeof o.raw === 'string' ? { raw: o.raw } : {}) };
}

/**
 * What L2 put on the card must come from the message: an entry's money is a number the owner said (a misheard
 * "saadhe teen sau" -> 300 goes to L3), or, when every number said is a quantity, the price list's amount for
 * items that were really mentioned (Gemma once invented "120 kg cheeni" for "Chhotu ko 120 udhaar"). Entries with
 * no money (0 or less) are not L2's to make. Returns what is wrong, or undefined when the card is grounded.
 */
export function groundingProblem(env: Envelope, text: string, memory: ShopMemory): string | undefined {
  const a = env.action as Record<string, any>;
  const WRITES = ['sale', 'payment_in', 'payment_out', 'purchase', 'price_set', 'limit_set'];
  const money = ['total', 'amount', 'price', 'limit'].map(k => a[k]).find((v): v is number => typeof v === 'number');
  if (money === undefined) return undefined;
  if (WRITES.includes(a.intent) && money <= 0 && a.intent !== 'limit_set') return `${a.intent} of ${money}`;
  const tokens = normalize(text).tokens;
  const said = tokens.flatMap(t => (t.n !== undefined ? [t.n] : []));
  const words = ' ' + tokens.map(t => t.t).join(' ') + ' ';
  const mentioned = (it: { id?: string; name: string }) => {
    const known = it.id ? memory.items.find(x => x.id === it.id) : undefined;
    return [it.name, ...(known ? [known.name, ...(known.aliases ?? [])] : [])].some(k => words.includes(' ' + fold(k.toLowerCase()) + ' '));
  };
  const lines: any[] = Array.isArray(a.items) ? a.items : [];
  const unmentioned = lines.find(l => !mentioned(l.item));
  if (unmentioned) return `item "${unmentioned.item.name}" was not in the message`;
  if (!said.length || said.some(n => Math.abs(n - money) < 0.01)) return undefined;
  // numbers said are quantities and the money is the price list's: fine when each line matches its price
  const qtys = lines.map(l => l.qty);
  const priced = lines.every(l => {
    const it = memory.items.find(x => x.id === l.item.id);
    const q = it ? toBaseQty(l.qty, l.unit, it.unit) : undefined;
    const price = a.intent === 'purchase' ? it?.buyPrice : it?.sellPrice;
    return q !== undefined && price !== undefined && typeof l.amount === 'number' && Math.abs(l.amount - q * price) < 1;
  });
  if (lines.length && said.every(n => qtys.includes(n)) && priced) return undefined;
  return `amount ${money} is not a number in the message`;
}
