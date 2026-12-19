// OWNER: Jaivin (packages/api-client). Browser client for apps/api. apps/web imports only this; never fetch("/api/..") directly.
import {
  Envelope,
  type Action,
  type CardEdits,
  type LearnField,
  type AgentPort,
  type CollectionTrendPoint,
  type CustomerInsightsResult,
  type DataPort,
  type DateRangeKey,
  type DaySummary,
  type DetailedDailySummary,
  type ItemPriceHistorySeries,
  type KhataScoreResult,
  type LedgerEntry,
  type PartyBalance,
  type PartyDetailInsightsResult,
  type PartyRef,
  type PaymentModeFilter,
  type ItemRef,
  type ShopMemory,
  type SupplierInsightsResult,
  type SupplierSpendRow,
  type UdhaarAgeingResult,
} from '@vyapaar/core';

import { accessClient, sessionFetch, type SessionOptions } from './access';
export { AccessError, type SessionOptions } from './access';
const DEFAULT_TIMEOUT_MS = 12_000;
const FRIENDLY_FALLBACK = 'Abhi jawab nahi de pa raha hu, thodi der me try karo.';

export function createAgent(baseUrl = '', options?: SessionOptions): AgentPort {
  const fetch = sessionFetch(options);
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
  /** Present when an undo really undid something (price_set, stock_signal, or a money entry). */
  undone?: { intent: string };
  auditId?: string;
  links?: { whatsapp?: string; upi?: string; khata?: string };
  orderDraft?: { url: string; message: string; totalEstimate: number; items: unknown[]; addOnSuggestions: { name: string }[] };
  cancelled?: boolean;
  label?: string;
  isAdvice?: boolean;
  fallbackReason?: string;
  /** Tap choices for an unknown name ("Kya aapka matlab A ya B hai?" or a guessed customer on "pakka?"). */
  options?: { label: string; partyId: string; text: string }[];
}

/**
 * DataPort that reads through apps/api (/api/data/*), so the app shows exactly what the server saved
 * (Supabase, or the seeded demo shop when Supabase is down). Writes go through the message pipeline:
 * saveAction = confirm an envelope, undoLast = /api/undo.
 */
export function createRemoteData(baseUrl = '', shopId = 'demo-shop', userId = 'owner', options?: SessionOptions): DataPort & { storage(): Promise<string> } {
  const fetch = sessionFetch(options);
  const base = baseUrl.replace(/\/+$/, '');
  const qs = (extra: Record<string, string> = {}) => '?' + new URLSearchParams({ shopId, ...extra }).toString();
  async function getJson<T>(path: string): Promise<T> {
    const r = await fetch(`${base}/api/data${path}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as T;
  }
  const api = createApiClient(baseUrl, options);
  let storage = 'unknown';
  return {
    async loadMemory() {
      const res = await getJson<{ memory: ShopMemory; storage: string }>(`/memory${qs()}`);
      storage = res.storage;
      return res.memory;
    },
    async storage() {
      return storage;
    },
    async saveAction(env: Envelope) {
      const res = await api.confirmAction({ shopId, userId, envelope: env });
      if (!res.saved) throw new Error(res.reply || 'not saved');
      return res.saved;
    },
    async undoLast() {
      await api.undo({ shopId, userId });
      return { undoneId: 'last' };
    },
    balances: (type?: 'customer' | 'supplier') => getJson<PartyBalance[]>(`/balances${qs(type ? { type } : {})}`),
    balanceOf: (partyId: string) => getJson<PartyBalance>(`/balance/${encodeURIComponent(partyId)}${qs()}`),
    ledger: (partyId: string, limit = 20) =>
      getJson<LedgerEntry[]>(`/ledger/${encodeURIComponent(partyId)}${qs({ limit: String(limit) })}`),
    todaySummary: () => getJson<DaySummary>(`/summary${qs()}`),
    async khataToken(partyId: string) {
      return (await getJson<{ token: string }>(`/khata-token/${encodeURIComponent(partyId)}${qs()}`)).token;
    },
  };
}

export interface HealthResponse {
  ok: boolean;
  storage: 'supabase' | 'demo';
  setup?: { storageReason?: string; missing: string[]; gemini: 'on' | 'missing'; learning?: LearningStatus };
  layers: { l1: { ready: boolean }; l2: { reachable: boolean; model?: string }; l3: { configured: boolean; modelSet: boolean } };
}

/** v1.2 learning: on = Supabase, memory = demo data (lost on restart), needs_migration_005 = run supabase/migrations/005_learning.sql. */
export type LearningStatus = 'on' | 'memory' | 'needs_migration_005';

/** One learned fact of this shop, as /api/fix and /api/data/corrections return it. */
export interface LearnedRow {
  field: LearnField;
  phrase: string;
  value: string;
  label: string;
  count: number;
  trusted: boolean;
  learnable: boolean;
  lastUsed?: string;
}

/** Input of POST /api/fix: the card's Envelope and what the owner changed on it. */
export interface FixInput {
  shopId: string;
  userId: string;
  wrong: Envelope;
  edits: CardEdits;
  /** id of the saved entry the card shows (it is undone and replaced) */
  savedId?: string;
  /** pending "pakka?" confirmation the edit replaces */
  confirmationId?: string;
  role?: 'owner' | 'employee';
  language?: ClientLanguage;
}
export interface FixResponse extends MessageApiResponse {
  learned: LearnedRow[];
  learningError?: string;
}

export interface BillScanItemResponse {
  name: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
  matchedItem: ItemRef;
  isNew: boolean;
  /** matched by a word the shop taught us (2 identical fixes) */
  learned?: boolean;
  baseUnit?: string;
  baseUnitRate?: number;
  previousBuyPrice?: number;
  priceChangePct?: number;
  priceAlert: boolean;
}

export interface BillPriceAlert {
  itemName: string;
  previousBuyPrice: number;
  newBuyPrice: number;
  unit: string;
  changePct: number;
}

export interface ScanBillResponse {
  supplier: PartyRef;
  supplier_name: string;
  bill_date: string;
  items: BillScanItemResponse[];
  total: number;
  confidence: number;
  priceAlerts: BillPriceAlert[];
  attempts: number;
  latencyMs: number;
}

export interface ConfirmBillRequest {
  shopId: string;
  userId: string;
  role?: 'owner' | 'employee';
  supplier_name: string;
  /** the supplier as the bill photo says it (scan response `supplier_name`), for learning */
  supplier_raw?: string;
  supplier_id?: string;
  bill_date: string;
  items: {
    name: string;
    matchedId?: string;
    isNew?: boolean;
    qty: number;
    unit: string;
    rate: number;
    amount: number;
  }[];
  total: number;
  confidence: number;
}

export interface ConfirmBillResponse {
  reply: string;
  saved: { id: string; savedAt: string };
  auditId: string;
  envelope: Envelope;
  supplier: PartyRef;
  supplierBalance?: PartyBalance;
  priceAlerts: BillPriceAlert[];
  orderMatch?: {
    orderId?: string;
    matched: { name: string; qty: number; unit: string }[];
    missing: { name: string; qty: number; unit: string }[];
    extra: { name: string; qty: number; unit: string }[];
    qtyDiff: { name: string; ordered: number; got: number; unit: string }[];
    complete: boolean;
  };
  priceHistoryAdded: number;
  latencyMs: number;
}

export class ApiHttpError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = code;
  }
}

export interface DailySummaryResponse {
  summary: DetailedDailySummary;
  storage?: 'supabase' | 'demo';
  shopName?: string;
  summaryText: string;
  whatsappShareUrl: string;
  dues?: { customerTotal: number; supplierTotal: number };
  reorderList?: { itemId?: string; name: string; addedAt: string }[];
  reply: string;
  latencyMs: number;
  metrics: Record<string, unknown>;
}

export interface AnalyticsResponse {
  storage: 'supabase' | 'demo';
  shopId: string;
  shopName: string;
  days: number;
  transactionCount: number;
  udhaarAgeing: UdhaarAgeingResult;
  topCustomers: {
    partyId: string;
    name: string;
    phone?: string;
    balance: number;
    oldestUnpaidDays: number | null;
    khataScore: KhataScoreResult;
  }[];
  collectionTrend: CollectionTrendPoint[];
  supplierSpend: SupplierSpendRow[];
  buyPriceHistory: ItemPriceHistorySeries[];
  khataScores: KhataScoreResult[];
}

export interface KhataScoresResponse {
  storage: 'supabase' | 'demo';
  scores: KhataScoreResult[];
}

export function createApiClient(baseUrl = '', options?: SessionOptions) {
  const fetch = sessionFetch(options);
  const base = baseUrl.replace(/\/+$/, '');
  async function postJson<T>(path: string, body: unknown, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
    const r = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) {
      const errObj = (json as { error?: { code?: string; message?: string } })?.error;
      throw new ApiHttpError(errObj?.message ?? `HTTP ${r.status}`, r.status, errObj?.code);
    }
    return json as T;
  }

  async function getJson<T>(path: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
    const r = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
    const json = (await r.json().catch(() => null)) as T | { error?: { code?: string; message?: string } } | null;
    if (!r.ok) {
      const errObj = (json as { error?: { code?: string; message?: string } } | null)?.error;
      throw new ApiHttpError(errObj?.message ?? `HTTP ${r.status}`, r.status, errObj?.code);
    }
    return json as T;
  }

  return {
    ...accessClient(base, fetch),
    sendMessage(input: { shopId: string; userId: string; text: string; role?: 'owner' | 'employee'; language?: ClientLanguage; source?: 'voice' | 'text' | 'photo' }) {
      return postJson<MessageApiResponse>('/api/message', input);
    },
    confirmAction(input: { shopId: string; userId: string; confirmationId?: string; envelope?: Envelope; confirmed?: boolean; role?: 'owner' | 'employee'; language?: ClientLanguage }) {
      return postJson<MessageApiResponse>('/api/confirm', input);
    },
    undo(input: { shopId: string; userId: string; role?: 'owner' | 'employee' }) {
      return postJson<{ reply: string; undone?: { intent: string }; layerUsed: Envelope['layer']; latencyMs: number }>('/api/undo', input);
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
    /** v1.2: the owner fixed a card (or a "pakka?" entry): save the corrected entry and count what was learned. */
    fix(input: FixInput) {
      return postJson<FixResponse>('/api/fix', input);
    },
    /** v1.2: what this shop has learned (Settings). */
    async learned(shopId: string) {
      const r = await fetch(`${base}/api/data/corrections?${new URLSearchParams({ shopId })}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      const json = await r.json();
      if (!r.ok) throw new Error((json as { error?: { message?: string } })?.error?.message ?? `HTTP ${r.status}`);
      return json as { learning: LearningStatus; rows: LearnedRow[] };
    },
    async dailySummary(input: { shopId: string; userId: string; role?: 'owner' | 'employee' }) {
      const q = new URLSearchParams({ shopId: input.shopId, userId: input.userId });
      if (input.role) q.set('role', input.role);
      const r = await fetch(`${base}/api/summary/daily?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      const json = await r.json();
      if (!r.ok) throw new Error((json as { error?: { message?: string } })?.error?.message ?? `HTTP ${r.status}`);
      return json as DailySummaryResponse;
    },
    async analytics(input: { shopId: string; userId: string; days?: number; role?: 'owner' | 'employee' }) {
      const q = new URLSearchParams({
        shopId: input.shopId,
        userId: input.userId,
        days: String(input.days ?? 30),
      });
      if (input.role) q.set('role', input.role);
      const r = await fetch(`${base}/api/analytics?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      const json = await r.json();
      if (!r.ok) throw new Error((json as { error?: { message?: string } })?.error?.message ?? `HTTP ${r.status}`);
      return json as AnalyticsResponse;
    },
    async khataScores(input: { shopId: string }) {
      const q = new URLSearchParams({ shopId: input.shopId });
      const r = await fetch(`${base}/api/analytics/scores?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      const json = await r.json();
      if (!r.ok) throw new Error((json as { error?: { message?: string } })?.error?.message ?? `HTTP ${r.status}`);
      return json as KhataScoresResponse;
    },
    /** GET /api/health: which data source and AI layers are live, and the names of missing .env keys. */
    async health() {
      const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<HealthResponse>;
    },
    async metrics() {
      const r = await fetch(`${base}/api/metrics`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ totalRequests: number; localHandledPct: number; l1HandledPct: number; headline: string }>;
    },
    reminderLink(input: { shopId: string; partyId?: string; customerName?: string; phone?: string; amount?: number; language?: ClientLanguage; note?: string }) {
      return postJson<{ url: string; upiUrl: string; message: string; language: ClientLanguage; loggedId?: string; throttled?: boolean }>('/api/links/reminder', input);
    },
    async dueReminders(input: { shopId: string }) {
      const q = new URLSearchParams({ shopId: input.shopId });
      const r = await fetch(`${base}/api/links/reminders/due?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{
        gapDays: number;
        items: {
          partyId: string;
          name: string;
          phone?: string;
          balance: number;
          oldestDue?: string;
          canSend: boolean;
          lastSentAt?: string;
          nextAt?: string;
          whatsappUrl: string;
          upiUrl?: string;
        }[];
      }>;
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
    async priceComparison(input: { shopId: string; itemId?: string }) {
      const q = new URLSearchParams({ shopId: input.shopId });
      if (input.itemId) q.set('itemId', input.itemId);
      const r = await fetch(`${base}/api/data/price-comparison?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{
        items: {
          itemId: string;
          itemName: string;
          unit: string;
          suppliers: { supplierId?: string; supplierName: string; unitPrice: number; unit: string; at: string }[];
        }[];
      }>;
    },
    async getSettings(input: { shopId: string }) {
      const q = new URLSearchParams({ shopId: input.shopId });
      const r = await fetch(`${base}/api/settings?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ upiId?: string; employeeMode: boolean; hasPin: boolean; persisted: boolean }>;
    },
    saveSettings(input: { shopId: string; upiId?: string; employeeMode?: boolean; pin?: string }) {
      return postJson<{ result: string; settings: { upiId?: string; employeeMode: boolean; hasPin: boolean; persisted: boolean } }>(
        '/api/settings',
        input,
      );
    },
    setOwnerPin(input: { shopId: string; oldPin?: string; newPin: string }) {
      return postJson<{ result: string; settings: { upiId?: string; employeeMode: boolean; hasPin: boolean; persisted: boolean } }>(
        '/api/settings/pin',
        input,
      );
    },
    checkOwnerPin(input: { shopId: string; pin: string }) {
      return postJson<{ result: string; ok: boolean }>('/api/settings/pin/check', input);
    },
    async reorder(input: { shopId: string }) {
      const q = new URLSearchParams({ shopId: input.shopId });
      const r = await fetch(`${base}/api/reorder?${q}`, { signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{
        due: {
          itemId: string;
          name: string;
          unit: string;
          reason: 'gap' | 'khatam' | 'standing';
          nudge: string;
          gapDays?: number;
          daysSince?: number;
          lastQty?: number;
          lastUnit?: string;
          supplierId?: string;
          supplierName?: string;
        }[];
        standing: {
          id: string;
          itemId: string;
          itemName?: string;
          qty: number;
          unit: string;
          supplierId?: string;
          supplierName?: string;
          everyDays: number;
          active: boolean;
        }[];
        pendingOrders: {
          id: string;
          supplierId: string;
          supplierName?: string;
          status: string;
          at: string;
          lines: { itemId?: string; name: string; qty: number; unit: string }[];
          whatsappUrl: string;
        }[];
        inactive: { id: string; name: string; lastUsedAt?: string; active: boolean }[];
        inactiveDays: number;
        items: { id: string; name: string; unit: string }[];
        suppliers: { id: string; name: string; phone?: string }[];
      }>;
    },
    saveStandingOrder(input: {
      shopId: string;
      id?: string;
      itemId: string;
      qty: number;
      unit: string;
      supplierId?: string;
      everyDays: number;
      active?: boolean;
    }) {
      return postJson<{ standing: unknown }>('/api/reorder/standing', input);
    },
    sweepInactiveItems(input: { shopId: string }) {
      return postJson<{ swept: string[]; inactiveCount: number }>('/api/reorder/inactive/sweep', input);
    },
    setOrderStatus(input: { shopId: string; orderId: string; status: 'draft' | 'pending' | 'sent' | 'received' | 'partial' | 'cancelled' }) {
      return postJson<{ ok: boolean }>(`/api/reorder/orders/${encodeURIComponent(input.orderId)}/status`, {
        shopId: input.shopId,
        status: input.status,
      });
    },
    /** POST /api/scan-bill: send compressed bill JPEG (base64/dataURL) to Gemini Flash vision OCR. */
    scanBill(input: { shopId: string; image: string; mimeType?: string }) {
      return postJson<ScanBillResponse>('/api/scan-bill', input, 45_000);
    },
    /** POST /api/scan-bill/confirm: save reviewed bill as purchase, add supplier payable, update price_history. */
    confirmBill(input: ConfirmBillRequest) {
      return postJson<ConfirmBillResponse>('/api/scan-bill/confirm', input, DEFAULT_TIMEOUT_MS);
    },
    /** POST /api/transcribe: cross-browser voice transcription fallback via Gemini Flash audio. */
    transcribeAudio(input: { audio: string; mimeType?: string; lang?: 'hi-IN' | 'gu-IN' | 'en-IN' }) {
      return postJson<{ text: string; latencyMs: number; model: string }>('/api/transcribe', input, 25_000);
    },
    /** GET /api/analytics/customers: filtered customer page tiles, remind-today, graphs, and list metadata. */
    customerInsights(params: {
      shopId: string;
      userId?: string;
      range?: DateRangeKey;
      from?: string;
      to?: string;
      mode?: PaymentModeFilter;
    }) {
      const q = new URLSearchParams({ shopId: params.shopId });
      if (params.userId) q.set('userId', params.userId);
      if (params.range) q.set('range', params.range);
      if (params.from) q.set('from', params.from);
      if (params.to) q.set('to', params.to);
      if (params.mode) q.set('mode', params.mode);
      return getJson<CustomerInsightsResult & { storage: 'supabase' | 'demo'; shopName: string }>(
        `/api/analytics/customers?${q.toString()}`,
      );
    },
    /** GET /api/analytics/suppliers: filtered supplier page tiles, pay schedule, alerts, graphs, and cash-flow forecast. */
    supplierInsights(params: {
      shopId: string;
      userId?: string;
      range?: DateRangeKey;
      from?: string;
      to?: string;
      supplierId?: string;
      itemId?: string;
    }) {
      const q = new URLSearchParams({ shopId: params.shopId });
      if (params.userId) q.set('userId', params.userId);
      if (params.range) q.set('range', params.range);
      if (params.from) q.set('from', params.from);
      if (params.to) q.set('to', params.to);
      if (params.supplierId) q.set('supplierId', params.supplierId);
      if (params.itemId) q.set('itemId', params.itemId);
      return getJson<SupplierInsightsResult & { storage: 'supabase' | 'demo'; shopName: string }>(
        `/api/analytics/suppliers?${q.toString()}`,
      );
    },
    /** GET /api/analytics/party/:id: balance-over-time mini graph, avg repay days, Khata score + reason, credit limit %. */
    partyInsights(params: { shopId: string; partyId: string }) {
      const q = new URLSearchParams({ shopId: params.shopId });
      return getJson<PartyDetailInsightsResult & { storage: 'supabase' | 'demo' }>(
        `/api/analytics/party/${encodeURIComponent(params.partyId)}?${q.toString()}`,
      );
    },
  };
}
