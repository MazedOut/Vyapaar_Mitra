// OWNER: Jaivin (apps/api). Real-query analytics loader for Supabase Postgres (with DataPort ledger fallback for demo mode).
// Zero hardcoded chart numbers: every metric is computed from real rows via @vyapaar/core pure functions.
import {
  computeBuyPriceHistory,
  computeCollectionTrend,
  computeCustomerInsights,
  computeDailySummary,
  computeKhataScore,
  computePartyDetailInsights,
  computeSupplierInsights,
  computeSupplierSpend,
  computeUdhaarAgeing,
  formatDailySummaryText,
  resolveDateRange,
  toIstDateKey,
  type AnalyticsParty,
  type AnalyticsPricePoint,
  type AnalyticsTx,
  type CollectionTrendPoint,
  type CustomerInsightsResult,
  type DateRangeKey,
  type DetailedDailySummary,
  type InsightPendingOrder,
  type InsightReminderLog,
  type ItemPriceHistorySeries,
  type KhataScoreResult,
  type PartyDetailInsightsResult,
  type PaymentModeFilter,
  type ReorderDueItem,
  type SupplierInsightsResult,
  type SupplierSpendRow,
  type UdhaarAgeingResult,
} from '@vyapaar/core';
import type { SupabaseDataPort } from '@vyapaar/data';
import { getActiveReorderList, getShopState, loadShopMemory } from './store';

export interface LoadedAnalyticsRaw {
  storage: 'supabase' | 'demo';
  shopName: string;
  parties: AnalyticsParty[];
  transactions: AnalyticsTx[];
  priceHistory: AnalyticsPricePoint[];
  reorderDue: ReorderDueItem[];
  reminders: InsightReminderLog[];
  pendingOrders: InsightPendingOrder[];
}

export interface AnalyticsBundle {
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

function isSupabaseDataPort(data: unknown): data is SupabaseDataPort {
  return Boolean(data && typeof data === 'object' && 'client' in data && 'shopId' in data);
}

/** Loads real transactions, splits, parties, price_history, and reorder_cycle_stats from Supabase or active DataPort. */
export async function loadAnalyticsRaw(shopId: string, days = 90): Promise<LoadedAnalyticsRaw> {
  const state = getShopState(shopId);
  await state.ready;

  if (state.mode === 'supabase' && isSupabaseDataPort(state.data)) {
    const db = state.data.client;
    const dbShopId = state.data.shopId;
    const sinceIso = new Date(Date.now() - Math.max(days, 180) * 86_400_000).toISOString();

    const [shopRes, partiesRes, itemsRes, txRes, splitsRes, phRes, reorderRes, remRes, ordRes] = await Promise.all([
      db.from('shops').select('name').eq('id', dbShopId).maybeSingle(),
      db.from('parties').select('id, name, type, phone, credit_limit').eq('shop_id', dbShopId),
      db.from('items').select('id, name, unit').eq('shop_id', dbShopId),
      db
        .from('transactions')
        .select('id, kind, party_id, total, status, created_at')
        .eq('shop_id', dbShopId)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: true }),
      db
        .from('payment_splits')
        .select('transaction_id, method, amount, paid_at')
        .eq('shop_id', dbShopId)
        .gte('paid_at', sinceIso),
      db
        .from('price_history')
        .select('item_id, supplier_id, side, price, unit, source, at')
        .eq('shop_id', dbShopId)
        .eq('side', 'buy')
        .order('at', { ascending: true }),
      db
        .from('reorder_cycle_stats')
        .select('item_id, item_name, avg_cycle_days, needs_reorder')
        .eq('shop_id', dbShopId)
        .eq('needs_reorder', true),
      db
        .from('reminders')
        .select('party_id, sent_at, status')
        .eq('shop_id', dbShopId)
        .gte('sent_at', new Date(Date.now() - 30 * 86_400_000).toISOString()),
      db
        .from('orders')
        .select('id, supplier_id, status, created_at, order_items(item_id, item_name, qty, unit)')
        .eq('shop_id', dbShopId)
        .in('status', ['draft', 'pending', 'sent', 'partial'])
        .order('created_at', { ascending: false }),
    ]);

    if (partiesRes.error) throw new Error(`analytics parties: ${partiesRes.error.message}`);
    if (txRes.error) throw new Error(`analytics transactions: ${txRes.error.message}`);
    if (splitsRes.error) throw new Error(`analytics splits: ${splitsRes.error.message}`);

    const parties: AnalyticsParty[] = (partiesRes.data ?? []).map(p => ({
      id: p.id,
      name: p.name,
      type: p.type === 'supplier' ? 'supplier' : 'customer',
      phone: p.phone ?? undefined,
      creditLimit: p.credit_limit !== null ? Number(p.credit_limit) : undefined,
    }));

    const splitsByTx = new Map<string, AnalyticsTx['splits']>();
    for (const sp of splitsRes.data ?? []) {
      const list = splitsByTx.get(sp.transaction_id) ?? [];
      list.push({
        method: sp.method as AnalyticsTx['splits'][number]['method'],
        amount: Number(sp.amount),
        paidAt: sp.paid_at,
      });
      splitsByTx.set(sp.transaction_id, list);
    }

    const transactions: AnalyticsTx[] = (txRes.data ?? []).map(t => ({
      id: t.id,
      kind: t.kind as AnalyticsTx['kind'],
      partyId: t.party_id ?? undefined,
      total: Number(t.total),
      status: t.status === 'undone' ? 'undone' : 'active',
      createdAt: t.created_at,
      splits: splitsByTx.get(t.id) ?? [],
    }));

    const itemById = new Map((itemsRes.data ?? []).map(i => [i.id, i]));
    const partyById = new Map(parties.map(p => [p.id, p]));

    const priceHistory: AnalyticsPricePoint[] = (phRes.data ?? []).map(ph => {
      const item = itemById.get(ph.item_id);
      return {
        itemId: ph.item_id,
        itemName: item?.name ?? ph.item_id,
        unit: ph.unit,
        supplierId: ph.supplier_id ?? undefined,
        supplierName: ph.supplier_id ? partyById.get(ph.supplier_id)?.name : undefined,
        side: 'buy',
        price: Number(ph.price),
        source: ph.source,
        at: ph.at,
      };
    });

    const reorderFromDb: ReorderDueItem[] = (reorderRes.data ?? [])
      .filter(r => Boolean(r.item_name))
      .map(r => ({
        itemId: r.item_id ?? undefined,
        name: r.item_name ?? '',
        reason: 'khatam',
        avgCycleDays: r.avg_cycle_days !== null ? Number(r.avg_cycle_days) : null,
      }));

    // Merge any active in-memory reorder items not already listed.
    const seen = new Set(reorderFromDb.map(r => r.name.toLowerCase()));
    for (const r of getActiveReorderList(shopId)) {
      if (!seen.has(r.name.toLowerCase())) {
        reorderFromDb.push({ itemId: r.itemId, name: r.name, reason: 'reorder_list' });
      }
    }

    const reminders: InsightReminderLog[] = (remRes?.data ?? []).map(r => ({
      partyId: r.party_id,
      at: r.sent_at,
      status: r.status === 'dismissed' ? 'dismissed' : r.status === 'undone' ? 'undone' : 'sent',
    }));

    const pendingOrders: InsightPendingOrder[] = (ordRes?.data ?? []).map((o: any) => {
      const sup = partyById.get(o.supplier_id);
      const lines = (o.order_items ?? []).map((l: any) => ({
        itemId: l.item_id ?? undefined,
        name: l.item_name,
        qty: Number(l.qty),
        unit: l.unit,
      }));
      const msg = `${sup?.name ?? 'Supplier'}: ${lines.map((l: any) => `${l.qty} ${l.unit} ${l.name}`).join(', ')}`;
      const cleanPhone = (sup?.phone ?? '').replace(/\D/g, '');
      return {
        id: o.id,
        supplierId: o.supplier_id,
        supplierName: sup?.name,
        status: o.status,
        at: o.created_at,
        lines,
        whatsappUrl: cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`,
      };
    });

    return {
      storage: 'supabase',
      shopName: shopRes.data?.name ?? 'Vyapaar Mitra',
      parties,
      transactions,
      priceHistory,
      reorderDue: reorderFromDb,
      reminders,
      pendingOrders,
    };
  }

  // Demo mode: read directly from the shop's active DataPort ledger (no hardcoded charts).
  const memory = await loadShopMemory(shopId);
  const parties: AnalyticsParty[] = memory.parties.map(p => ({
    id: p.id,
    name: p.name,
    type: p.type,
    phone: p.phone,
    creditLimit: p.creditLimit,
  }));

  const seenTx = new Set<string>();
  const transactions: AnalyticsTx[] = [];
  for (const p of parties) {
    const entries = await state.data.ledger(p.id, 500);
    for (const e of entries) {
      if (seenTx.has(e.id)) continue;
      seenTx.add(e.id);
      transactions.push({
        id: e.id,
        kind: e.kind,
        partyId: p.id,
        total: e.total,
        status: e.status,
        createdAt: e.at,
        splits: e.splits.map(s => ({ method: s.method, amount: s.amount })),
      });
    }
  }

  const priceHistory: AnalyticsPricePoint[] = state.richDemo ? [...state.richDemo.priceHistory] : [];
  if (!state.richDemo) {
    for (const item of memory.items) {
      if (item.buyPrice !== undefined && item.buyPrice > 0) {
        priceHistory.push({
          itemId: item.id,
          itemName: item.name,
          unit: item.unit,
          side: 'buy',
          price: item.buyPrice,
          source: 'seed',
          at: new Date().toISOString(),
        });
      }
    }
  }

  // Merge any runtime bill priceHistory entries
  for (const ph of state.priceHistory) {
    if (ph.side !== 'buy') continue;
    priceHistory.push({
      itemId: ph.itemId ?? ph.itemName.toLowerCase(),
      itemName: ph.itemName,
      unit: ph.unit,
      supplierId: ph.supplierId,
      supplierName: ph.supplierName,
      side: 'buy',
      price: ph.price,
      source: ph.source,
      at: ph.at,
    });
  }

  const reorderDue: ReorderDueItem[] = getActiveReorderList(shopId).map(r => {
    const rich = state.richDemo?.reorderDue.find(x => x.name.toLowerCase() === r.name.toLowerCase());
    return {
      itemId: r.itemId ?? rich?.itemId,
      name: r.name,
      reason: rich?.reason ?? 'reorder_list',
      avgCycleDays: rich?.avgCycleDays ?? null,
    };
  });

  const sinceRem = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const remRows = (await state.data.reminders?.(sinceRem).catch(() => [])) ?? [];
  const reminders: InsightReminderLog[] = remRows.map(r => ({
    partyId: r.partyId,
    at: r.at,
    status: r.status === 'dismissed' ? 'dismissed' : 'sent',
  }));

  const partyById = new Map(parties.map(p => [p.id, p]));
  const openOrders = (await state.data.orders?.(['draft', 'pending', 'sent', 'partial']).catch(() => [])) ?? [];
  const pendingOrders: InsightPendingOrder[] = openOrders.length
    ? openOrders.map(o => {
        const sup = partyById.get(o.supplierId);
        const msg = `${sup?.name ?? 'Supplier'}: ${o.lines.map(l => `${l.qty} ${l.unit} ${l.name}`).join(', ')}`;
        const cleanPhone = (sup?.phone ?? '').replace(/\D/g, '');
        return {
          id: o.id,
          supplierId: o.supplierId,
          supplierName: sup?.name,
          status: o.status,
          at: o.at,
          lines: o.lines,
          whatsappUrl: cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`,
        };
      })
    : (state.richDemo?.pendingOrders ?? []);

  return {
    storage: 'demo',
    shopName: memory.shopName,
    parties,
    transactions,
    priceHistory,
    reorderDue,
    reminders,
    pendingOrders,
  };
}

export async function buildDetailedDailySummary(shopId: string, now = new Date()): Promise<{
  summary: DetailedDailySummary;
  storage: 'supabase' | 'demo';
  shopName: string;
  summaryText: string;
  whatsappShareUrl: string;
}> {
  const raw = await loadAnalyticsRaw(shopId, 90);
  const dateIst = toIstDateKey(now);
  const summary = computeDailySummary({
    dateIst,
    transactions: raw.transactions,
    reorderDue: raw.reorderDue,
    priceHistory: raw.priceHistory,
  });
  const summaryText = formatDailySummaryText(summary, raw.shopName);
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
  return { summary, storage: raw.storage, shopName: raw.shopName, summaryText, whatsappShareUrl };
}

export async function buildAnalyticsBundle(shopId: string, days = 30, now = new Date()): Promise<AnalyticsBundle> {
  const raw = await loadAnalyticsRaw(shopId, Math.max(days, 90));
  const customers = raw.parties.filter(p => p.type === 'customer');

  const udhaarAgeing = computeUdhaarAgeing(raw.parties, raw.transactions, now);
  const collectionTrend = computeCollectionTrend(raw.transactions, days, now);
  const supplierSpend = computeSupplierSpend(raw.parties, raw.transactions);
  const buyPriceHistory = computeBuyPriceHistory(raw.priceHistory);
  const khataScores = customers.map(c => computeKhataScore(c, raw.transactions, now));

  const scoreById = new Map(khataScores.map(s => [s.partyId, s]));
  const topCustomers = customers
    .map(c => {
      const ks = scoreById.get(c.id)!;
      return {
        partyId: c.id,
        name: c.name,
        phone: c.phone,
        balance: ks.currentDue,
        oldestUnpaidDays: ks.oldestUnpaidDays,
        khataScore: ks,
      };
    })
    .filter(c => c.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 10);

  return {
    storage: raw.storage,
    shopId,
    shopName: raw.shopName,
    days,
    transactionCount: raw.transactions.length,
    udhaarAgeing,
    topCustomers,
    collectionTrend,
    supplierSpend,
    buyPriceHistory,
    khataScores,
  };
}

export async function buildKhataScores(shopId: string, now = new Date()): Promise<{
  storage: 'supabase' | 'demo';
  scores: KhataScoreResult[];
}> {
  const raw = await loadAnalyticsRaw(shopId, 90);
  const scores = raw.parties
    .filter(p => p.type === 'customer')
    .map(c => computeKhataScore(c, raw.transactions, now));
  return { storage: raw.storage, scores };
}

export async function buildCustomerInsights(
  shopId: string,
  opts: { range?: DateRangeKey; from?: string; to?: string; mode?: PaymentModeFilter } = {},
  now = new Date(),
): Promise<CustomerInsightsResult & { storage: 'supabase' | 'demo'; shopName: string }> {
  const range = resolveDateRange(opts.range ?? '30d', opts.from, opts.to, now);
  const raw = await loadAnalyticsRaw(shopId, Math.max(range.days * 2 + 10, 90));
  const res = computeCustomerInsights({
    parties: raw.parties,
    transactions: raw.transactions,
    reminders: raw.reminders,
    range,
    paymentMode: opts.mode ?? 'all',
    now,
  });
  return { storage: raw.storage, shopName: raw.shopName, ...res };
}

export async function buildSupplierInsights(
  shopId: string,
  opts: { range?: DateRangeKey; from?: string; to?: string; supplierId?: string; itemId?: string } = {},
  now = new Date(),
): Promise<SupplierInsightsResult & { storage: 'supabase' | 'demo'; shopName: string }> {
  const range = resolveDateRange(opts.range ?? '30d', opts.from, opts.to, now);
  const raw = await loadAnalyticsRaw(shopId, Math.max(range.days * 2 + 10, 90));
  const res = computeSupplierInsights({
    parties: raw.parties,
    transactions: raw.transactions,
    priceHistory: raw.priceHistory,
    reorderDue: raw.reorderDue,
    pendingOrders: raw.pendingOrders,
    range,
    supplierId: opts.supplierId,
    itemId: opts.itemId,
    now,
  });
  return { storage: raw.storage, shopName: raw.shopName, ...res };
}

export async function buildPartyDetailInsights(
  shopId: string,
  partyId: string,
  now = new Date(),
): Promise<(PartyDetailInsightsResult & { storage: 'supabase' | 'demo' }) | null> {
  const raw = await loadAnalyticsRaw(shopId, 180);
  const party = raw.parties.find(p => p.id === partyId);
  if (!party) return null;
  const res = computePartyDetailInsights({ party, transactions: raw.transactions, now });
  return { storage: raw.storage, ...res };
}
