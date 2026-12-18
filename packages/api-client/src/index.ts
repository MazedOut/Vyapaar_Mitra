// OWNER: Jaivin (packages/api-client). Browser client for apps/api. apps/web imports only this; never fetch("/api/..") directly.
import { Envelope, type Action, type AgentPort, type DaySummary, type ShopMemory } from '@vyapaar/core';

const DEFAULT_TIMEOUT_MS = 12_000;
const FRIENDLY_FALLBACK = 'Abhi jawab nahi de pa raha hu, thodi der me try karo.';

export function createAgent(baseUrl = ''): AgentPort {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    async parseL3(text: string, memory: ShopMemory) {
      try {
        const r = await fetch(`${base}/api/parse-l3`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text, memory }),
          signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return Envelope.parse(await r.json());
      } catch {
        return { action: { intent: 'chat', text }, confidence: 0, layer: 'L3', route: 'l3', needsConfirm: false, confirmReasons: [], raw: text };
      }
    },
    async advice(question: string, summary?: DaySummary) {
      try {
        const r = await fetch(`${base}/api/advice`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question, summary }),
          signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = (await r.json()) as { answer?: unknown };
        return typeof data.answer === 'string' && data.answer.trim() ? data.answer : FRIENDLY_FALLBACK;
      } catch {
        return FRIENDLY_FALLBACK;
      }
    },
  };
}

export type ClientLanguage = 'hinglish' | 'hi' | 'gu' | 'en';

export interface MessageApiResponse {
  reply: string;
  action: Action;
  envelope: Envelope;
  needsConfirmation: boolean;
  confirmQuestion?: string;
  confirmationId?: string;
  blocked?: boolean;
  layerUsed: Envelope['layer'];
  latencyMs: number;
  saved?: { id: string; savedAt: string };
  auditId?: string;
  links?: { whatsapp?: string; upi?: string; khata?: string };
}

export function createApiClient(baseUrl = '') {
  const base = baseUrl.replace(/\/+$/, '');
  async function postJson<T>(path: string, body: unknown): Promise<T> {
    const r = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    const json = await r.json();
    if (!r.ok) {
      const message = (json as { error?: { message?: string } })?.error?.message ?? `HTTP ${r.status}`;
      throw new Error(message);
    }
    return json as T;
  }

  return {
    sendMessage(input: { shopId: string; userId: string; text: string; role?: 'owner' | 'employee'; language?: ClientLanguage }) {
      return postJson<MessageApiResponse>('/api/message', input);
    },
    confirmAction(input: { shopId: string; userId: string; confirmationId?: string; envelope?: Envelope; confirmed?: boolean; role?: 'owner' | 'employee' }) {
      return postJson<MessageApiResponse>('/api/confirm', input);
    },
    undo(input: { shopId: string; userId: string; role?: 'owner' | 'employee' }) {
      return postJson<{ reply: string; layerUsed: Envelope['layer']; latencyMs: number }>('/api/undo', input);
    },
    submitCorrection(
      input:
        | { shopId: string; userId: string; wrong: Envelope; fix: { partyId?: string; items?: { index: number; itemId: string }[] } }
        | { shopId: string; userId: string; heard: string; correct: string },
    ) {
      return postJson<{ reply: string; learned: { kind: 'party' | 'item'; id: string; alias: string }[]; latencyMs: number }>(
        '/api/correction',
        input,
      );
    },
    async dailySummary(input: { shopId: string; userId: string; role?: 'owner' | 'employee' }) {
      const q = new URLSearchParams({ shopId: input.shopId, userId: input.userId });
      if (input.role) q.set('role', input.role);
      const r = await fetch(`${base}/api/summary/daily?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      const json = await r.json();
      if (!r.ok) throw new Error((json as { error?: { message?: string } })?.error?.message ?? `HTTP ${r.status}`);
      return json as { summary: DaySummary; reply: string; latencyMs: number; metrics: Record<string, unknown> };
    },
    async metrics() {
      const r = await fetch(`${base}/api/metrics`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ totalRequests: number; localHandledPct: number; l1HandledPct: number; headline: string }>;
    },
    reminderLink(input: { shopId: string; partyId?: string; customerName?: string; phone?: string; amount?: number; language?: ClientLanguage; note?: string }) {
      return postJson<{ url: string; upiUrl: string; message: string; language: ClientLanguage }>('/api/links/reminder', input);
    },
    orderDraftLink(input: {
      shopId: string;
      supplierId?: string;
      supplierName?: string;
      phone?: string;
      language?: ClientLanguage;
      items: { itemId?: string; name: string; qty: number; unit: string; unitPrice?: number }[];
    }) {
      return postJson<{ url: string; message: string; totalEstimate: number; addOnSuggestions: { name: string }[] }>(
        '/api/links/order',
        input,
      );
    },
  };
}
