// OWNER: Jaivin (apps/api). Server-side shop state wrapper over Ananya's DataPort (@vyapaar/data)
// plus append-only audit log, pending "pakka?" confirmations, reorder list, and last purchase prices.
// Never deletes audit or transaction entries; undo marks them status = 'undone'.
import { isBillScan, type Action, type Correction, type CorrectionEvent, type CorrectionRecord, type DataPort, type DaySummary, type Envelope, type LearnedCorrection, type LedgerEntry, type OrderLine, type PartyBalance, type ShopMemory, type StandingOrder } from '@vyapaar/core';
import { createMockData, createSupabaseData, type SupabaseDataPort } from '@vyapaar/data';
import { getConfig } from './env';
import type { LayerUsed } from './metrics';
import type { CustomerLanguage } from './links';
import { getShopMemberRole } from './supabaseAdmin';
import { seedRichDemoData, type RichDemoBundle } from './demo30Day';

export type UserRole = 'owner' | 'employee';
export type StorageMode = 'supabase' | 'demo';

/** The shop the web app talks to. In Supabase mode it maps to SHOP_ID (seed: Shree Ganesh Kirana). */
export const DEMO_SHOP_ID = 'demo-shop';

export interface AuditEntry {
  auditId: string;
  shopId: string;
  userId: string;
  role: UserRole;
  intent: Action['intent'];
  action: Action;
  envelope: Envelope;
  layerUsed: LayerUsed;
  latencyMs: number;
  txId?: string;
  createdAt: string;
  status: 'active' | 'undone';
  undoneAt?: string;
  undoneBy?: string;
  meta?: { previousPrice?: number; itemId?: string; reorderName?: string };
}

export interface PendingConfirmation {
  confirmationId: string;
  shopId: string;
  userId: string;
  role: UserRole;
  envelope: Envelope;
  layerUsed: LayerUsed;
  latencyMs: number;
  createdAt: string;
  expiresAt: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired';
}

export interface ReorderItem {
  itemId?: string;
  name: string;
  addedAt: string;
  addedBy: string;
  active: boolean;
}

export interface PriceHistoryEntry {
  itemId?: string;
  itemName: string;
  supplierId?: string;
  supplierName: string;
  side: 'buy' | 'sell';
  price: number;
  unit: string;
  source: 'bill' | 'owner';
  at: string;
}

export interface ShopState {
  shopId: string;
  data: DataPort;
  mode: StorageMode;
  /** Why this shop is on demo data although Supabase keys are set (shown by /api/health). */
  fallbackReason?: string;
  /** Resolves once the Supabase connection has been checked (and swapped for demo data if it failed). */
  ready: Promise<void>;
  auditLog: AuditEntry[];
  pending: Map<string, PendingConfirmation>;
  reorderList: ReorderItem[];
  lastPrices: Record<string, number>;
  priceHistory: PriceHistoryEntry[];
  corrections: (Correction & { at: string; userId: string })[];
  partyLanguages: Record<string, CustomerLanguage>;
  /** Fallback settings/PIN state when migration 006 has not run on Supabase yet. */
  localSettings: { employeeMode: boolean; pin?: string; tries: number; lockedUntil: number };
  /** Active voice order draft being edited before sending on WhatsApp. */
  openOrderDraft?: { orderId?: string; supplierId?: string; supplierName: string; phone?: string; lines: OrderLine[] };
  /** Fallback standing orders when migration 006 has not run yet. */
  localStandingOrders: StandingOrder[];
  /** Rich 60-day demo extras (price history, pending orders, reorder nudges) when DEMO_30DAY=1. */
  richDemo?: RichDemoBundle;
}

const CONFIRM_TTL_MS = 15 * 60 * 1000;
const PROBE_TIMEOUT_MS = 4000;
const shops = new Map<string, ShopState>();

function supabaseKey(): string {
  const cfg = getConfig();
  return cfg.supabaseServiceRoleKey || cfg.supabaseAnonKey;
}

export function wantsSupabase(): boolean {
  const cfg = getConfig();
  if (cfg.dataMode === 'demo') return false;
  return Boolean(cfg.supabaseUrl && supabaseKey());
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDemoShop = (shopId: string) => shopId === DEMO_SHOP_ID || shopId === getConfig().supabaseShopId;
const resolveSupabaseShopId = (shopId: string) => (shopId === DEMO_SHOP_ID ? getConfig().supabaseShopId : shopId);
const usesSupabaseShop = (shopId: string) => isDemoShop(shopId) || UUID_RE.test(shopId);

function demoData(shopId: string): DataPort {
  // Only the shop the app uses gets opening balances; other ids (tests, new shops) start empty.
  return createMockData({ seed: isDemoShop(shopId) });
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

function fallBackToDemo(state: ShopState, why: string): void {
  if (state.mode === 'demo') return;
  console.warn(`[data] Supabase unavailable for ${state.shopId} (${why}); using DATA_MODE=demo (seeded in-memory shop).`);
  state.data = demoData(state.shopId);
  state.mode = 'demo';
  state.fallbackReason = why;
}

function createShopState(shopId: string): ShopState {
  const cfg = getConfig();
  const state = {
    shopId,
    data: demoData(shopId),
    mode: 'demo',
    ready: Promise.resolve(),
    auditLog: [],
    pending: new Map(),
    reorderList: [],
    lastPrices: {},
    priceHistory: [],
    corrections: [],
    partyLanguages: {},
    localSettings: { employeeMode: false, tries: 0, lockedUntil: 0 },
    localStandingOrders: [],
  } as ShopState;

  if (wantsSupabase() && usesSupabaseShop(shopId)) {
    // Ananya's DataPort (packages/data) is the single source of truth for SQL/RPC shapes.
    // Try the service key first, then the anon key: 004_rls.sql grants tables to anon/authenticated only,
    // so a service key without GRANTs gets "permission denied" while the anon key (with RLS) works.
    const keys = [cfg.supabaseServiceRoleKey, cfg.supabaseAnonKey].filter((k, i, a) => k && a.indexOf(k) === i);
    state.mode = 'supabase';
    state.ready = (async () => {
      let lastErr = 'no key';
      const targetShopId = resolveSupabaseShopId(shopId);
      for (const [i, key] of keys.entries()) {
        const data = createSupabaseData(cfg.supabaseUrl, key, targetShopId);
        try {
          const m = await withTimeout(data.loadMemory(), PROBE_TIMEOUT_MS);
          if (!m.parties.length && !m.items.length) throw new Error('shop has no parties/items (seed not loaded?)');
          state.data = data;
          const which = key === cfg.supabaseServiceRoleKey ? 'service key' : 'anon key';
          console.log(`[data] Supabase connected with the ${which}: ${m.shopName} (${m.parties.length} parties, ${m.items.length} items).`);
          return;
        } catch (e) {
          lastErr = (e as Error).message;
          if (i < keys.length - 1) console.warn(`[data] Supabase refused the first key (${lastErr}); trying the next key.`);
          if (/timeout|fetch failed|network|ENOTFOUND|ECONN/i.test(lastErr)) break; // DB unreachable: no point retrying
        }
      }
      if (cfg.dataMode === 'supabase') console.error(`[data] DATA_MODE=supabase but the check failed: ${lastErr}`);
      fallBackToDemo(state, lastErr);
    })();
  } else if (process.env.DEMO_30DAY === '1' && isDemoShop(shopId)) {
    const empty = createMockData({ seed: false });
    state.data = empty;
    state.ready = (async () => {
      state.richDemo = await seedRichDemoData(empty);
      state.reorderList = state.richDemo.reorderDue.map(r => ({
        itemId: r.itemId,
        name: r.name,
        addedAt: new Date().toISOString(),
        addedBy: 'demo-seed',
        active: true,
      }));
      console.log(`[data] DEMO_30DAY=1 active: seeded 60-day demo shop (${state.richDemo.priceHistory.length} price pts, ${state.richDemo.pendingOrders.length} pending orders).`);
    })();
  }
  return state;
}

export function getShopState(shopId: string): ShopState {
  const key = shopId.trim() || DEMO_SHOP_ID;
  let state = shops.get(key);
  if (!state) {
    state = createShopState(key);
    shops.set(key, state);
  }
  return state;
}

/** Run a data call. If Supabase is unreachable twice in a row mid-demo, switch this shop to demo data. */
const netFailures = new Map<string, number>();
async function useData<T>(shopId: string, fn: (d: DataPort) => Promise<T>): Promise<T> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.mode === 'demo') return fn(state.data);
  try {
    const out = await withTimeout(fn(state.data), 12_000);
    netFailures.set(state.shopId, 0);
    return out;
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    // Network / timeout errors mean the DB may be down; anything else is a real error worth surfacing.
    if (!/timeout|fetch failed|network|ENOTFOUND|ECONN/i.test(msg)) throw e;
    const n = (netFailures.get(state.shopId) ?? 0) + 1;
    netFailures.set(state.shopId, n);
    if (n < 2) {
      console.warn(`[data] Supabase slow or unreachable (${msg}); retrying once.`);
      return withTimeout(fn(state.data), 12_000);
    }
    fallBackToDemo(state, msg);
    return fn(state.data);
  }
}

// Shop memory (parties, items, aliases) is read on every message; cache it briefly and drop it on any write.
const MEMORY_TTL_MS = 30_000;
const memoryCache = new Map<string, { at: number; memory: Promise<ShopMemory> }>();
export function invalidateMemory(shopId: string): void {
  memoryCache.delete(getShopState(shopId).shopId);
}

/**
 * Save the non-money actions (price_set, stock_signal, order_draft) through Ananya's save_action RPC,
 * which writes items/price_history, stock_events and orders. Demo data keeps them in server memory only.
 */
export async function persistSideEffect(shopId: string, env: Envelope): Promise<{ id: string; savedAt: string } | null> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.mode !== 'supabase') return null;
  invalidateMemory(shopId); // prices and new items change shop memory
  return useData(shopId, d => d.saveAction(env));
}

/** Log a WhatsApp reminder in the reminders table (Supabase only). */
export async function persistReminder(shopId: string, partyId: string, amount: number): Promise<void> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.mode !== 'supabase') return;
  await useData(shopId, d => (d as SupabaseDataPort).recordReminder(partyId, amount, 'whatsapp'));
}

/** Names (never values) of the keys the server is missing, and why it is on demo data. */
export async function configStatus(shopId = DEMO_SHOP_ID): Promise<{
  storage: StorageMode;
  storageReason?: string;
  missing: string[];
  ai: { gemini: 'on' | 'missing' };
  learning: LearningStatus;
}> {
  const cfg = getConfig();
  const missing: string[] = [];
  if (cfg.dataMode !== 'demo') {
    if (!cfg.supabaseUrl) missing.push('SUPABASE_URL');
    if (!cfg.supabaseServiceRoleKey && !cfg.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY');
  }
  if (!cfg.geminiApiKey) missing.push('GEMINI_API_KEY');
  if (cfg.geminiApiKey && !cfg.geminiModel) missing.push('GEMINI_MODEL');
  const state = getShopState(shopId);
  await state.ready;
  const storageReason =
    state.mode === 'supabase'
      ? undefined
      : cfg.dataMode === 'demo'
        ? 'DATA_MODE=demo'
        : missing.some(m => m.startsWith('SUPABASE'))
          ? 'keys_missing'
          : `unreachable: ${state.fallbackReason ?? 'unknown'}`;
  return {
    storage: state.mode,
    storageReason,
    missing,
    ai: { gemini: cfg.geminiApiKey && cfg.geminiModel ? 'on' : 'missing' },
    learning: await learningStatus(shopId),
  };
}

// ---------- learning the shop's language (v1.2; learning task, logged in docs/qa/BUGS.md) ----------

/** on = saved in Supabase; memory = demo data (lost on restart); needs_migration_005 = Supabase without 005_learning.sql. */
export type LearningStatus = 'on' | 'memory' | 'needs_migration_005';

export async function learningStatus(shopId = DEMO_SHOP_ID): Promise<LearningStatus> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.mode === 'demo') return 'memory';
  try {
    // the data layer leaves memory.learned undefined until the migration has added the columns
    return (await loadShopMemory(shopId)).learned ? 'on' : 'needs_migration_005';
  } catch {
    return 'needs_migration_005';
  }
}

/**
 * Count the owner's field corrections for this shop. Returns the updated rows, or `error` when nothing could
 * be stored (Supabase without migration 005). Never throws: the corrected entry is saved either way.
 */
export async function persistLearned(shopId: string, events: CorrectionEvent[]): Promise<{ rows: LearnedCorrection[]; error?: string }> {
  invalidateMemory(shopId); // the next sentence must see the new counts
  const rows: LearnedCorrection[] = [];
  try {
    for (const e of events) {
      const row = await useData(shopId, async d => {
        if (!d.recordCorrection) throw new Error('this data source cannot store corrections');
        return d.recordCorrection(e);
      });
      rows.push(row);
    }
    return { rows };
  } catch (e) {
    const err = e as Error & { code?: string };
    const error = err.code === 'MIGRATION_005_MISSING' ? 'needs_migration_005' : err.message;
    console.error(`[learning] corrections not stored: ${error}`);
    return { rows, error };
  } finally {
    invalidateMemory(shopId);
  }
}

export function listLearned(shopId: string): Promise<CorrectionRecord[]> {
  return useData(shopId, async d => (d.listCorrections ? d.listCorrections() : []));
}

/** Undo one saved entry (a card that the owner fixed). Marks it undone, never deletes. */
export function persistUndoById(shopId: string, id: string): Promise<{ undoneId: string } | null> {
  invalidateMemory(shopId);
  return useData(shopId, async d => (d.undoById ? d.undoById(id) : null));
}

export async function storageMode(shopId = DEMO_SHOP_ID): Promise<StorageMode> {
  const state = getShopState(shopId);
  await state.ready;
  return state.mode;
}

export function resetAllStores(): void {
  shops.clear();
}

export async function resolveUserRole(shopId: string, userId: string, claimedRole?: UserRole): Promise<UserRole> {
  const cfg = getConfig();
  // Persisted employee mode overrides client claims server-side.
  const st = await getShopSettings(shopId).catch(() => null);
  if (st?.employeeMode) return 'employee';
  // With a service key, trust shop_members server-side; a client can never self-promote past its DB role.
  if (cfg.supabaseServiceRoleKey && (await storageMode(shopId)) === 'supabase') {
    const dbRole = await getShopMemberRole(cfg.supabaseShopId, userId);
    if (dbRole) return dbRole;
  }
  if (cfg.employeeUserIds.has(userId)) return 'employee';
  if (/\b(emp|employee|staff|helper)\b/i.test(userId) || userId.toLowerCase().startsWith('emp')) return 'employee';
  if (claimedRole === 'employee') return 'employee';
  return 'owner';
}

export async function getShopSettings(shopId: string): Promise<{ upiId?: string; employeeMode: boolean; hasPin: boolean; persisted: boolean }> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.data.settings) {
    try {
      return await state.data.settings();
    } catch {
      // Migration 006 not run yet: fall back to server memory cleanly.
    }
  }
  const memory = await loadShopMemory(shopId).catch(() => undefined);
  return {
    upiId: memory?.upiId,
    employeeMode: state.localSettings.employeeMode,
    hasPin: Boolean(state.localSettings.pin),
    persisted: false,
  };
}

function checkLocalPin(state: ShopState, pin?: string): 'ok' | 'wrong' | 'locked' | 'no_pin' {
  const ls = state.localSettings;
  if (!ls.pin) return 'no_pin';
  if (ls.lockedUntil > Date.now()) return 'locked';
  if (pin === ls.pin) { ls.tries = 0; return 'ok'; }
  ls.tries += 1;
  if (ls.tries >= 5) ls.lockedUntil = Date.now() + 5 * 60_000;
  return 'wrong';
}

export async function saveShopSettings(
  shopId: string,
  s: { upiId?: string; employeeMode?: boolean; pin?: string },
): Promise<'ok' | 'wrong' | 'locked' | 'bad_upi'> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.data.saveSettings) {
    try {
      const res = await state.data.saveSettings(s);
      if (s.upiId !== undefined && res === 'ok') invalidateMemory(shopId);
      return res;
    } catch {
      // Migration 006 not run yet: fall back to server memory cleanly.
    }
  }
  if (s.upiId !== undefined || (s.employeeMode === false && state.localSettings.employeeMode)) {
    const c = checkLocalPin(state, s.pin);
    if (c !== 'ok' && c !== 'no_pin') return c;
  }
  if (s.upiId !== undefined) {
    if (s.upiId && !/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$/.test(s.upiId)) return 'bad_upi';
    const memory = await loadShopMemory(shopId);
    memory.upiId = s.upiId || undefined;
  }
  if (s.employeeMode !== undefined) state.localSettings.employeeMode = s.employeeMode;
  return 'ok';
}

export async function setShopOwnerPin(
  shopId: string,
  oldPin: string | undefined,
  newPin: string,
): Promise<'ok' | 'wrong' | 'locked' | 'bad_pin' | 'bad_upi'> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.data.setOwnerPin) {
    try {
      return await state.data.setOwnerPin(oldPin, newPin);
    } catch {
      // Fallback below
    }
  }
  if (!/^\d{4,6}$/.test(newPin)) return 'bad_pin';
  const c = checkLocalPin(state, oldPin);
  if (c !== 'ok' && c !== 'no_pin') return c;
  state.localSettings.pin = newPin;
  state.localSettings.tries = 0;
  state.localSettings.lockedUntil = 0;
  return 'ok';
}

export async function checkShopOwnerPin(shopId: string, pin: string): Promise<'ok' | 'wrong' | 'locked' | 'bad_upi' | 'no_pin'> {
  const state = getShopState(shopId);
  await state.ready;
  if (state.data.checkOwnerPin) {
    try {
      return await state.data.checkOwnerPin(pin);
    } catch {
      // Fallback below
    }
  }
  return checkLocalPin(state, pin);
}

export function loadShopMemory(shopId: string): Promise<ShopMemory> {
  const key = getShopState(shopId).shopId;
  const hit = memoryCache.get(key);
  if (hit && Date.now() - hit.at < MEMORY_TTL_MS) return hit.memory;
  const memory = useData(shopId, d => d.loadMemory());
  memoryCache.set(key, { at: Date.now(), memory });
  memory.catch(() => memoryCache.delete(key));
  return memory;
}

export function getBalances(shopId: string, type?: 'customer' | 'supplier'): Promise<PartyBalance[]> {
  return useData(shopId, d => d.balances(type));
}

export function getBalanceOf(shopId: string, partyId: string): Promise<PartyBalance> {
  return useData(shopId, d => d.balanceOf(partyId));
}

export function getLedger(shopId: string, partyId: string, limit?: number): Promise<LedgerEntry[]> {
  return useData(shopId, d => d.ledger(partyId, limit));
}

export function getTodaySummary(shopId: string): Promise<DaySummary> {
  return useData(shopId, d => d.todaySummary());
}

export function getKhataToken(shopId: string, partyId: string): Promise<string> {
  return useData(shopId, d => d.khataToken(partyId));
}

export function persistAction(shopId: string, env: Envelope): Promise<{ id: string; savedAt: string }> {
  invalidateMemory(shopId); // a save can create a new party or item
  const state = getShopState(shopId);
  return useData(shopId, d =>
    // a fixed bill ("Badlo" on a bill card) stays a photo entry, like the first save in persistPurchaseBill
    state.mode === 'supabase' && isBillScan(env) ? savePhotoPurchase(d as SupabaseDataPort, env) : d.saveAction(env),
  );
}

function savePhotoPurchase(d: SupabaseDataPort, env: Envelope): Promise<{ id: string; savedAt: string }> {
  const a = env.action as Extract<Action, { intent: 'purchase' }>;
  return d.recordPurchase({
    party: a.party,
    items: a.items,
    total: a.total,
    raw: env.raw,
    source: 'photo',
    layer: env.layer ?? 'L3',
    at: env.at,
  });
}

/**
 * Save a scanned purchase bill:
 * - In Supabase mode, calls recordPurchase(..., source: 'photo') which atomically saves the
 *   purchase transaction (supplier payable), transaction_items, stock_events, items.buy_price,
 *   and price_history (side='buy', source='bill').
 * - In demo mode, saves through DataPort.saveAction (updates supplier payable) and also updates
 *   in-memory items / lastPrices / priceHistory so subsequent scans detect >5% price rises.
 */
export async function persistPurchaseBill(
  shopId: string,
  env: Envelope,
  memory: ShopMemory,
  priceEntries: PriceHistoryEntry[],
): Promise<{ id: string; savedAt: string }> {
  if (env.action.intent !== 'purchase') {
    throw new Error('persistPurchaseBill requires a purchase envelope');
  }
  const state = getShopState(shopId);
  await state.ready;
  invalidateMemory(shopId);

  const saved = await useData(shopId, async d => {
    if (state.mode === 'supabase') return savePhotoPurchase(d as SupabaseDataPort, env);
    return d.saveAction(env);
  });

  // Track buy price history & update in-memory item catalog (covers demo mode immediately).
  for (const entry of priceEntries) {
    state.priceHistory.push(entry);
    if (entry.price > 0) {
      if (entry.itemId) state.lastPrices[entry.itemId] = entry.price;
      state.lastPrices[entry.itemName.trim().toLowerCase()] = entry.price;
    }
    if (state.mode === 'demo') {
      const existing = entry.itemId
        ? memory.items.find(i => i.id === entry.itemId)
        : memory.items.find(i => i.name.toLowerCase() === entry.itemName.trim().toLowerCase());
      if (existing) {
        existing.buyPrice = entry.price;
      } else {
        const unit = (['kg', 'l', 'pc', 'pkt'].includes(entry.unit) ? entry.unit : 'pc') as 'kg' | 'l' | 'pc' | 'pkt';
        memory.items.push({
          id: 'i' + (memory.items.length + 1),
          name: entry.itemName,
          unit,
          aliases: [entry.itemName.toLowerCase()],
          buyPrice: entry.price,
        });
      }
    }
  }
  recordLastPurchasePrices(shopId, env);
  return saved;
}

export function getPriceHistory(shopId: string): PriceHistoryEntry[] {
  return [...getShopState(shopId).priceHistory];
}

export function persistUndoLast(shopId: string): Promise<{ undoneId: string } | null> {
  invalidateMemory(shopId);
  return useData(shopId, d => d.undoLast());
}

export async function persistCorrection(shopId: string, userId: string, c: Correction): Promise<void> {
  const state = getShopState(shopId);
  invalidateMemory(shopId); // learned aliases must apply to the next sentence
  state.corrections.push({ ...c, at: new Date().toISOString(), userId });
  await useData(shopId, async d => d.saveCorrection?.(c)).catch(() => {
    console.error('[data] failed to persist correction');
  });
}

export function createPendingConfirmation(params: {
  shopId: string;
  userId: string;
  role: UserRole;
  envelope: Envelope;
  layerUsed: LayerUsed;
  latencyMs: number;
}): PendingConfirmation {
  const state = getShopState(params.shopId);
  const record: PendingConfirmation = {
    confirmationId: crypto.randomUUID(),
    shopId: params.shopId,
    userId: params.userId,
    role: params.role,
    envelope: params.envelope,
    layerUsed: params.layerUsed,
    latencyMs: params.latencyMs,
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + CONFIRM_TTL_MS,
    status: 'pending',
  };
  state.pending.set(record.confirmationId, record);
  return record;
}

export function getPendingConfirmation(shopId: string, confirmationId: string): PendingConfirmation | null {
  const state = getShopState(shopId);
  const item = state.pending.get(confirmationId);
  if (!item) return null;
  if (item.status === 'pending' && Date.now() > item.expiresAt) {
    item.status = 'expired';
  }
  return item;
}

export function recordAudit(entry: Omit<AuditEntry, 'auditId' | 'createdAt' | 'status'>): AuditEntry {
  const state = getShopState(entry.shopId);
  const full: AuditEntry = {
    ...entry,
    auditId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: 'active',
  };
  state.auditLog.push(full);
  return full;
}

export function recordLastPurchasePrices(shopId: string, env: Envelope): void {
  if (env.action.intent !== 'purchase') return;
  const state = getShopState(shopId);
  for (const line of env.action.items) {
    if (line.unitPrice !== undefined && line.unitPrice > 0) {
      if (line.item.id) state.lastPrices[line.item.id] = line.unitPrice;
      state.lastPrices[line.item.name.trim().toLowerCase()] = line.unitPrice;
    }
  }
}

export function addToReorderList(shopId: string, itemId: string | undefined, name: string, userId: string): void {
  const state = getShopState(shopId);
  const existing = state.reorderList.find(
    r => r.active && ((itemId && r.itemId === itemId) || r.name.toLowerCase() === name.trim().toLowerCase()),
  );
  if (existing) {
    existing.addedAt = new Date().toISOString();
    return;
  }
  state.reorderList.push({ itemId, name: name.trim(), addedAt: new Date().toISOString(), addedBy: userId, active: true });
}

export function getActiveReorderList(shopId: string): { itemId?: string; name: string; addedAt: string }[] {
  return getShopState(shopId)
    .reorderList.filter(r => r.active)
    .map(({ itemId, name, addedAt }) => ({ itemId, name, addedAt }));
}

export function getLastPricesSnapshot(shopId: string, memory: ShopMemory): Record<string, number> {
  const state = getShopState(shopId);
  const prices: Record<string, number> = {};
  for (const item of memory.items) {
    if (item.buyPrice !== undefined) {
      prices[item.id] = item.buyPrice;
      prices[item.name.trim().toLowerCase()] = item.buyPrice;
    }
  }
  return { ...prices, ...state.lastPrices };
}
