// OWNER: Jaivin (apps/api). Server-side shop state wrapper over Ananya's DataPort (@vyapaar/data)
// plus append-only audit log, pending "pakka?" confirmations, reorder list, and last purchase prices.
// Never deletes audit or transaction entries; undo marks them status = 'undone'.
import type { Action, Correction, DataPort, DaySummary, Envelope, PartyBalance, ShopMemory } from '@vyapaar/core';
import { createMockData } from '@vyapaar/data';
import { getConfig } from './env';
import type { LayerUsed } from './metrics';
import type { CustomerLanguage } from './links';
import {
  getShopMemberRole,
  isSupabaseConfigured,
  supabaseBalances,
  supabaseLoadMemory,
  supabaseSaveAction,
  supabaseSaveCorrection,
  supabaseTodaySummary,
  supabaseUndoLast,
} from './supabaseAdmin';

export type UserRole = 'owner' | 'employee';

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

export interface ShopState {
  shopId: string;
  data: DataPort;
  auditLog: AuditEntry[];
  pending: Map<string, PendingConfirmation>;
  reorderList: ReorderItem[];
  lastPrices: Record<string, number>;
  corrections: (Correction & { at: string; userId: string })[];
  partyLanguages: Record<string, CustomerLanguage>;
}

const CONFIRM_TTL_MS = 15 * 60 * 1000;
const shops = new Map<string, ShopState>();

function createShopState(shopId: string): ShopState {
  const data = createMockData(); // Ananya's DataPort implementation (packages/data/src/mock.ts)
  return {
    shopId,
    data,
    auditLog: [],
    pending: new Map(),
    reorderList: [],
    lastPrices: {},
    corrections: [],
    partyLanguages: {},
  };
}

export function getShopState(shopId: string): ShopState {
  const key = shopId.trim() || 'demo-shop';
  let state = shops.get(key);
  if (!state) {
    state = createShopState(key);
    shops.set(key, state);
  }
  return state;
}

export function resetAllStores(): void {
  shops.clear();
}

export async function resolveUserRole(shopId: string, userId: string, claimedRole?: UserRole): Promise<UserRole> {
  const cfg = getConfig();
  // When Supabase is configured, trust shop_members server-side — never let a client self-promote to owner.
  if (isSupabaseConfigured()) {
    const dbRole = await getShopMemberRole(shopId, userId);
    if (dbRole) return dbRole;
    return 'employee';
  }
  if (cfg.employeeUserIds.has(userId)) return 'employee';
  if (/\b(emp|employee|staff|helper)\b/i.test(userId) || userId.toLowerCase().startsWith('emp')) return 'employee';
  if (claimedRole === 'employee') return 'employee';
  return 'owner';
}

export async function loadShopMemory(shopId: string): Promise<ShopMemory> {
  const state = getShopState(shopId);
  if (isSupabaseConfigured()) {
    const remote = await supabaseLoadMemory(shopId).catch(() => null);
    if (remote) return remote;
  }
  return state.data.loadMemory();
}

export async function getBalances(shopId: string, type?: 'customer' | 'supplier'): Promise<PartyBalance[]> {
  const state = getShopState(shopId);
  if (isSupabaseConfigured()) {
    const remote = await supabaseBalances(shopId, type).catch(() => null);
    if (remote) return remote;
  }
  return state.data.balances(type);
}

export async function getBalanceOf(shopId: string, partyId: string): Promise<PartyBalance> {
  const state = getShopState(shopId);
  if (isSupabaseConfigured()) {
    const all = await supabaseBalances(shopId).catch(() => null);
    const match = all?.find(b => b.id === partyId);
    if (match) return match;
  }
  return state.data.balanceOf(partyId);
}

export async function getTodaySummary(shopId: string): Promise<DaySummary> {
  const state = getShopState(shopId);
  if (isSupabaseConfigured()) {
    const remote = await supabaseTodaySummary(shopId).catch(() => null);
    if (remote) return remote;
  }
  return state.data.todaySummary();
}

export async function getKhataToken(shopId: string, partyId: string): Promise<string> {
  return getShopState(shopId).data.khataToken(partyId);
}

export async function persistAction(
  shopId: string,
  env: Envelope,
): Promise<{ id: string; savedAt: string }> {
  const state = getShopState(shopId);
  if (isSupabaseConfigured()) {
    return supabaseSaveAction(shopId, env);
  }
  return state.data.saveAction(env);
}

export async function persistUndoLast(shopId: string): Promise<{ undoneId: string } | null> {
  const state = getShopState(shopId);
  if (isSupabaseConfigured()) {
    return supabaseUndoLast(shopId);
  }
  return state.data.undoLast();
}

export async function persistCorrection(shopId: string, userId: string, c: Correction): Promise<void> {
  const state = getShopState(shopId);
  state.corrections.push({ ...c, at: new Date().toISOString(), userId });
  await state.data.saveCorrection?.(c);
  if (isSupabaseConfigured()) {
    await supabaseSaveCorrection(shopId, c).catch(() => {
      console.error('[supabase] failed to persist correction');
    });
  }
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
