// OWNER: Ananya (packages/data). Real DataPort on Supabase. Keep DataPort signatures from packages/core/src/ports.ts.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Correction, DataPort, Envelope } from '@vyapaar/core';
import type { Database } from './database.types';
import { listCorrections, loadMemory, recordCorrection, saveCorrection, saveMemoryAlias } from './queries/memory';
import {
  addCreditSale,
  createSupplierOrder,
  markKhatam,
  receiveSupplierOrder,
  recordPaymentReceived,
  recordPurchase,
  recordReminder,
  recordSplitPayment,
  recordSupplierPayment,
  saveAction,
  undoById,
  undoLast,
  updatePrice,
} from './queries/save';
import { balanceOf, balances, getCustomerBalance, getKhataByToken, khataToken } from './queries/balances';
import { ledger, recentTransactions } from './queries/ledger';
import * as v13 from './queries/v13';
import { dbCustomers } from './customer-supabase';
import {
  dailySummary,
  getMonthlyAnalytics,
  getReorderCycleStats,
  getSupplierPriceComparison,
  todaySummary,
} from './queries/summary';

export function createSupabaseClient(url: string, key: string): SupabaseClient<Database> {
  return createClient<Database>(url, key);
}

export interface SupabaseDataPort extends DataPort {
  readonly client: SupabaseClient<Database>;
  readonly shopId: string;
  undoById(txId: string): Promise<{ undoneId: string } | null>;
  getCustomerBalance(partyIdOrName: string): ReturnType<typeof getCustomerBalance>;
  dailySummary(dateIst?: string): ReturnType<typeof dailySummary>;
  addCreditSale(input: Parameters<typeof addCreditSale>[2]): ReturnType<typeof addCreditSale>;
  recordSplitPayment(input: Parameters<typeof recordSplitPayment>[2]): ReturnType<typeof recordSplitPayment>;
  recordPaymentReceived(input: Parameters<typeof recordPaymentReceived>[2]): ReturnType<typeof recordPaymentReceived>;
  recordSupplierPayment(input: Parameters<typeof recordSupplierPayment>[2]): ReturnType<typeof recordSupplierPayment>;
  recordPurchase(input: Parameters<typeof recordPurchase>[2]): ReturnType<typeof recordPurchase>;
  markKhatam(item: Parameters<typeof markKhatam>[2], raw?: string): ReturnType<typeof markKhatam>;
  updatePrice(item: Parameters<typeof updatePrice>[2], price: number, unit: string, raw?: string): ReturnType<typeof updatePrice>;
  saveMemoryAlias(kind: 'party' | 'item', entityId: string, alias: string): Promise<boolean>;
  createSupplierOrder(party: Parameters<typeof createSupplierOrder>[2], items: Parameters<typeof createSupplierOrder>[3], raw?: string): ReturnType<typeof createSupplierOrder>;
  receiveSupplierOrder(orderId: string, billTotal?: number): Promise<string | null>;
  recordReminder(partyId: string, amount: number, channel?: 'whatsapp' | 'sms' | 'khata_link'): Promise<string>;
  recentTransactions(limit?: number): ReturnType<typeof recentTransactions>;
  getReorderCycleStats(): ReturnType<typeof getReorderCycleStats>;
  getSupplierPriceComparison(itemId?: string): ReturnType<typeof getSupplierPriceComparison>;
  getMonthlyAnalytics(): ReturnType<typeof getMonthlyAnalytics>;
  getKhataByToken(token: string): ReturnType<typeof getKhataByToken>;
}

export function createSupabaseData(url: string, anonKey: string, shopId: string): SupabaseDataPort {
  const db = createSupabaseClient(url, anonKey);

  return {
    client: db,
    ...dbCustomers(db, shopId),
    shopId,

    // Core DataPort methods (packages/core/src/ports.ts)
    loadMemory: () => loadMemory(db, shopId),
    saveAction: async (env: Envelope) => {
      const res = await saveAction(db, shopId, env);
      return { id: res.id, savedAt: res.savedAt };
    },
    undoLast: () => undoLast(db, shopId),
    balances: (type?: 'customer' | 'supplier') => balances(db, shopId, type),
    balanceOf: (partyId: string) => balanceOf(db, shopId, partyId),
    ledger: (partyId: string, limit?: number) => ledger(db, shopId, partyId, limit),
    todaySummary: () => todaySummary(db, shopId),
    khataToken: (partyId: string) => khataToken(db, shopId, partyId),
    saveCorrection: async (c: Correction) => { await saveCorrection(db, shopId, c); },
    recordCorrection: (c) => recordCorrection(db, shopId, c),
    listCorrections: () => listCorrections(db, shopId),

    // v1.3 (smart reorder, reminders, credit limit, settings): queries/v13.ts
    purchases: (since) => v13.purchases(db, shopId, since),
    khatamSignals: () => v13.khatamSignals(db, shopId),
    undoStockSignal: (id) => v13.undoStockSignal(db, shopId, id),
    undoPriceSet: (id, itemId, previousPrice) => v13.undoPriceSet(db, shopId, id, itemId, previousPrice),
    itemActivity: () => v13.itemActivity(db, shopId),
    setItemActive: (itemId, active) => v13.setItemActive(db, shopId, itemId, active),
    reminders: (since) => v13.reminders(db, shopId, since),
    logReminder: (partyId, amount) => v13.logReminder(db, shopId, partyId, amount),
    dismissReminder: (id) => v13.dismissReminder(db, shopId, id),
    orders: (status) => v13.orders(db, shopId, status),
    setOrderStatus: (orderId, status) => v13.setOrderStatus(db, shopId, orderId, status),
    setCreditLimit: (partyId, limit) => v13.setCreditLimit(db, shopId, partyId, limit),
    standingOrders: () => v13.standingOrders(db, shopId),
    saveStandingOrder: (s) => v13.saveStandingOrder(db, shopId, s),
    settings: () => v13.settings(db, shopId),
    saveSettings: (s) => v13.saveSettings(db, shopId, s),
    setOwnerPin: (oldPin, newPin) => v13.setOwnerPin(db, shopId, oldPin, newPin),
    checkOwnerPin: (pin) => v13.checkOwnerPin(db, shopId, pin),
    async ownerLockout() {
      const client = db as unknown as SupabaseClient;
      const { data, error } = await client.from('shop_secrets').select('failed_tries,locked_until')
        .eq('shop_id', shopId).single();
      if (error || !data) throw new Error('Lockout unavailable');
      return { tries: Number(data.failed_tries), lockedUntil: Date.parse(data.locked_until ?? '') || 0 };
    },

    // Extended typed data-access helpers (all SQL/RPCs encapsulated here)
    undoById: (txId: string) => undoById(db, shopId, txId),
    getCustomerBalance: (partyIdOrName: string) => getCustomerBalance(db, shopId, partyIdOrName),
    dailySummary: (dateIst?: string) => dailySummary(db, shopId, dateIst),
    addCreditSale: (input) => addCreditSale(db, shopId, input),
    recordSplitPayment: (input) => recordSplitPayment(db, shopId, input),
    recordPaymentReceived: (input) => recordPaymentReceived(db, shopId, input),
    recordSupplierPayment: (input) => recordSupplierPayment(db, shopId, input),
    recordPurchase: (input) => recordPurchase(db, shopId, input),
    markKhatam: (item, raw) => markKhatam(db, shopId, item, raw),
    updatePrice: (item, price, unit, raw) => updatePrice(db, shopId, item, price, unit, raw),
    saveMemoryAlias: (kind, entityId, alias) => saveMemoryAlias(db, shopId, kind, entityId, alias),
    createSupplierOrder: (party, items, raw) => createSupplierOrder(db, shopId, party, items, raw),
    receiveSupplierOrder: (orderId, billTotal) => receiveSupplierOrder(db, shopId, orderId, billTotal),
    recordReminder: (partyId, amount, channel) => recordReminder(db, shopId, partyId, amount, channel),
    recentTransactions: (limit?: number) => recentTransactions(db, shopId, limit),
    getReorderCycleStats: () => getReorderCycleStats(db, shopId),
    getSupplierPriceComparison: (itemId?: string) => getSupplierPriceComparison(db, shopId, itemId),
    getMonthlyAnalytics: () => getMonthlyAnalytics(db, shopId),
    getKhataByToken: (token: string) => getKhataByToken(db, token),
  };
}
