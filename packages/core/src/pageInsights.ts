// OWNER: Yash (packages/core). Pure page-level insights for Customers, Suppliers, and Party Detail screens.
// Zero network, zero database dependencies, zero hardcoded numbers. We do NOT count stock.
import {
  computeBuyPriceHistory,
  computeKhataScore,
  toIstDateKey,
  type AnalyticsParty,
  type AnalyticsPricePoint,
  type AnalyticsTx,
  type ItemPriceHistorySeries,
  type KhataScoreResult,
  type ReorderDueItem,
} from './analytics';
import { canRemind, REMINDER_GAP_DAYS } from './reorder';
import type { PayMethod } from './schema';

export type DateRangeKey = 'today' | '7d' | '30d' | 'month' | 'custom';
export type PaymentModeFilter = 'all' | 'cash' | 'upi' | 'card';
export type CustomerStatusFilter = 'all' | 'overdue30' | 'near_limit' | 'new' | '0-7' | '8-30' | '30+';

export interface ResolvedDateRange {
  key: DateRangeKey;
  from: string; // YYYY-MM-DD (IST)
  to: string; // YYYY-MM-DD (IST)
  prevFrom: string;
  prevTo: string;
  days: number;
  groupBy: 'day' | 'week';
  label: string;
}

export interface InsightReminderLog {
  partyId: string;
  at: string;
  status: 'sent' | 'undone' | 'dismissed';
}

export interface InsightPendingOrder {
  id: string;
  supplierId: string;
  supplierName?: string;
  status: string;
  at: string;
  lines: { itemId?: string; name: string; qty: number; unit: string }[];
  whatsappUrl: string;
}

const DAY_MS = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

function addDaysKey(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function diffDaysInclusive(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  return Math.max(1, Math.floor((b - a) / DAY_MS) + 1);
}

function shortDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return d && m ? `${d}/${m}` : dateKey;
}

function isValidDateKey(s?: string): s is string {
  return Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
}

function listDateKeys(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  for (let i = 0; i < 120 && cur <= to; i++) {
    out.push(cur);
    cur = addDaysKey(cur, 1);
  }
  return out;
}

/** Resolves a filter bar range (IST) plus an equal-length previous period for comparison. */
export function resolveDateRange(
  key: DateRangeKey = '30d',
  customFrom?: string,
  customTo?: string,
  now: Date | string = new Date(),
): ResolvedDateRange {
  const today = toIstDateKey(now);
  let from = today;
  let to = today;
  let label = 'Aaj';

  if (key === '7d') {
    from = addDaysKey(today, -6);
    label = '7 din';
  } else if (key === '30d') {
    from = addDaysKey(today, -29);
    label = '30 din';
  } else if (key === 'month') {
    from = `${today.slice(0, 7)}-01`;
    label = 'Is mahina';
  } else if (key === 'custom' && isValidDateKey(customFrom) && isValidDateKey(customTo)) {
    from = customFrom <= customTo ? customFrom : customTo;
    to = customFrom <= customTo ? customTo : customFrom;
    label = `${shortDate(from)}–${shortDate(to)}`;
  }

  const days = diffDaysInclusive(from, to);
  const prevTo = addDaysKey(from, -1);
  const prevFrom = addDaysKey(prevTo, -(days - 1));
  const groupBy: 'day' | 'week' = days > 21 ? 'week' : 'day';

  return { key, from, to, prevFrom, prevTo, days, groupBy, label };
}

/** Percentage delta comparing current vs previous period. null when both are 0. */
export function pctDelta(current: number, previous: number): number | null {
  if (previous <= 0 && current <= 0) return null;
  if (previous <= 0) return 100;
  return round1(((current - previous) / previous) * 100);
}

function splitSum(tx: AnalyticsTx, method: PayMethod): number {
  return round2(tx.splits.filter(s => s.method === method).reduce((a, s) => a + s.amount, 0));
}

function txCollectedByMode(tx: AnalyticsTx, mode: PaymentModeFilter): { cash: number; upi: number; card: number; total: number } {
  if (tx.kind !== 'sale' && tx.kind !== 'payment_in') return { cash: 0, upi: 0, card: 0, total: 0 };
  let cash = 0;
  let upi = 0;
  let card = 0;
  if (tx.splits.length > 0) {
    cash = splitSum(tx, 'cash');
    upi = splitSum(tx, 'upi');
    card = splitSum(tx, 'card');
  } else if (tx.kind === 'payment_in') {
    cash = tx.total;
  }
  if (mode === 'cash') { upi = 0; card = 0; }
  if (mode === 'upi') { cash = 0; card = 0; }
  if (mode === 'card') { cash = 0; upi = 0; }
  return { cash: round2(cash), upi: round2(upi), card: round2(card), total: round2(cash + upi + card) };
}

function txUdhaarGiven(tx: AnalyticsTx): number {
  return tx.kind === 'sale' ? splitSum(tx, 'udhaar') : 0;
}

function bucketKeys(keys: string[], groupBy: 'day' | 'week'): { bucketKey: string; label: string; keys: string[] }[] {
  if (groupBy === 'day') {
    return keys.map(k => ({ bucketKey: k, label: shortDate(k), keys: [k] }));
  }
  const out: { bucketKey: string; label: string; keys: string[] }[] = [];
  for (let i = 0; i < keys.length; i += 7) {
    const slice = keys.slice(i, i + 7);
    const start = slice[0];
    const end = slice[slice.length - 1];
    out.push({
      bucketKey: start,
      label: start === end ? shortDate(start) : `${shortDate(start)}–${shortDate(end)}`,
      keys: slice,
    });
  }
  return out;
}

/** One-line Hinglish insight for a percentage change. */
function trendInsight(metric: string, current: number, previous: number): string {
  const delta = pctDelta(current, previous);
  if (delta === null) return `${metric} is period me abhi ₹0 hai.`;
  if (previous <= 0) return `${metric} ${inr(current)} hua (pichhle period me ₹0 tha).`;
  if (Math.abs(delta) < 1) return `${metric} lagbhag stable hai (${inr(current)}).`;
  return delta > 0
    ? `${metric} ${Math.abs(delta)}% badha (${inr(current)} vs ${inr(previous)}).`
    : `${metric} ${Math.abs(delta)}% kam hua (${inr(current)} vs ${inr(previous)}).`;
}

/** Safe RFC-4180 CSV builder for chart export menus. */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
}

// ---------------------------------------------------------------------------
// Customer Page Insights
// ---------------------------------------------------------------------------

export interface CustomerRemindCandidate {
  partyId: string;
  name: string;
  phone?: string;
  balance: number;
  oldestUnpaidDays: number;
  canRemind: boolean;
  lastRemindedAt?: string;
  nextRemindAt?: string;
}

export interface CustomerPartyMeta {
  partyId: string;
  overdue30: boolean;
  nearLimit: boolean;
  limitPct: number | null;
  isNew: boolean;
  ageBucket: '0-7' | '8-30' | '30+' | 'none';
  oldestUnpaidDays: number | null;
  paymentModes: ('cash' | 'upi' | 'card')[];
  khataScore: KhataScoreResult;
}

export interface CustomerCollectionPoint {
  key: string;
  label: string;
  cash: number;
  upi: number;
  card: number;
  total: number;
  prevTotal: number;
}

export interface CustomerUdhaarFlowPoint {
  key: string;
  label: string;
  given: number;
  collected: number;
  prevGiven: number;
  prevCollected: number;
}

export interface CustomerInsightsResult {
  range: ResolvedDateRange;
  tiles: {
    totalReceivable: number;
    udhaarGiven: number;
    prevUdhaarGiven: number;
    udhaarGivenDeltaPct: number | null;
    udhaarCollected: number;
    prevUdhaarCollected: number;
    udhaarCollectedDeltaPct: number | null;
    cashCollected: number;
    upiCollected: number;
    cardCollected: number;
    totalCollected: number;
    prevTotalCollected: number;
    totalCollectedDeltaPct: number | null;
    recoveryPct: number;
    prevRecoveryPct: number;
    recoveryDeltaPts: number | null;
    overdue30Amount: number;
    overdue30Count: number;
  };
  remindToday: CustomerRemindCandidate[];
  collectionTrend: CustomerCollectionPoint[];
  udhaarFlow: CustomerUdhaarFlowPoint[];
  ageingBuckets: { key: '0-7' | '8-30' | '30+'; label: string; amount: number; count: number }[];
  topCustomers: { partyId: string; name: string; phone?: string; balance: number; oldestUnpaidDays: number | null; khataScore: KhataScoreResult }[];
  insights: {
    collection: string;
    udhaarFlow: string;
    ageing: string;
    topCustomers: string;
  };
  partyMeta: CustomerPartyMeta[];
}

function customerFifoLots(partyId: string, transactions: AnalyticsTx[], nowMs: number) {
  const events = transactions
    .filter(tx => tx.status === 'active' && tx.partyId === partyId && (tx.kind === 'sale' || tx.kind === 'payment_in'))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  const lots: { atMs: number; remaining: number }[] = [];
  for (const tx of events) {
    const tMs = Date.parse(tx.createdAt);
    if (tx.kind === 'sale') {
      const u = txUdhaarGiven(tx);
      if (u > 0) lots.push({ atMs: tMs, remaining: u });
    } else if (tx.kind === 'payment_in' && tx.total > 0) {
      let left = tx.total;
      for (const lot of lots) {
        if (left <= 0) break;
        if (lot.remaining <= 0) continue;
        const pay = Math.min(lot.remaining, left);
        lot.remaining = round2(lot.remaining - pay);
        left = round2(left - pay);
      }
    }
  }
  return lots
    .filter(l => l.remaining > 0.01)
    .map(l => ({ ...l, ageDays: Math.max(0, Math.floor((nowMs - l.atMs) / DAY_MS)) }));
}

export function computeCustomerInsights(input: {
  parties: AnalyticsParty[];
  transactions: AnalyticsTx[];
  reminders?: InsightReminderLog[];
  range: ResolvedDateRange;
  paymentMode?: PaymentModeFilter;
  now?: Date | string;
}): CustomerInsightsResult {
  const nowDate = typeof input.now === 'string' ? new Date(input.now) : (input.now ?? new Date());
  const nowMs = nowDate.getTime();
  const mode = input.paymentMode ?? 'all';
  const customers = input.parties.filter(p => p.type === 'customer');
  const customerIds = new Set(customers.map(c => c.id));
  const active = input.transactions.filter(tx => tx.status === 'active' && (tx.kind === 'sale' || tx.kind === 'payment_in') && (!tx.partyId || customerIds.has(tx.partyId)));

  // Per-party FIFO ageing & Khata score
  let b0_7 = 0, b8_30 = 0, b30 = 0;
  let c0_7 = 0, c8_30 = 0, c30 = 0;
  let totalReceivable = 0;
  const partyModesMap = new Map<string, Set<'cash' | 'upi' | 'card'>>();

  for (const tx of active) {
    const dk = toIstDateKey(tx.createdAt);
    if (dk < input.range.from || dk > input.range.to || !tx.partyId) continue;
    const set = partyModesMap.get(tx.partyId) ?? new Set();
    if (txCollectedByMode(tx, 'cash').total > 0) set.add('cash');
    if (txCollectedByMode(tx, 'upi').total > 0) set.add('upi');
    if (txCollectedByMode(tx, 'card').total > 0) set.add('card');
    partyModesMap.set(tx.partyId, set);
  }

  const partyMeta: CustomerPartyMeta[] = customers.map(c => {
    const lots = customerFifoLots(c.id, active, nowMs);
    const ks = computeKhataScore(c, active, nowDate);
    let p0 = 0, p8 = 0, p30 = 0;
    for (const l of lots) {
      if (l.ageDays <= 7) p0 += l.remaining;
      else if (l.ageDays <= 30) p8 += l.remaining;
      else p30 += l.remaining;
    }
    p0 = round2(p0); p8 = round2(p8); p30 = round2(p30);
    b0_7 += p0; b8_30 += p8; b30 += p30;
    if (p0 > 0) c0_7++;
    if (p8 > 0) c8_30++;
    if (p30 > 0) c30++;
    const bal = round2(p0 + p8 + p30);
    totalReceivable += bal;
    const limitPct = bal > 0 && c.creditLimit && c.creditLimit > 0 ? Math.round((bal / c.creditLimit) * 100) : null;
    const ageBucket: CustomerPartyMeta['ageBucket'] = p30 > 0 ? '30+' : p8 > 0 ? '8-30' : p0 > 0 ? '0-7' : 'none';
    return {
      partyId: c.id,
      overdue30: p30 > 0,
      nearLimit: limitPct !== null && limitPct >= 80,
      limitPct,
      isNew: ks.band === 'new',
      ageBucket,
      oldestUnpaidDays: lots.length ? Math.max(...lots.map(l => l.ageDays)) : null,
      paymentModes: [...(partyModesMap.get(c.id) ?? [])],
      khataScore: ks,
    };
  });

  // Top 3 "Aaj kisko yaad dilaye": oldest dues, not reminded in past 3 days
  const reminderCutoffMs = nowMs - REMINDER_GAP_DAYS * DAY_MS;
  const lastSentByParty = new Map<string, string>();
  for (const r of input.reminders ?? []) {
    if (r.status !== 'sent') continue;
    const prev = lastSentByParty.get(r.partyId);
    if (!prev || r.at > prev) lastSentByParty.set(r.partyId, r.at);
  }
  const customerById = new Map(customers.map(c => [c.id, c]));
  const remindToday: CustomerRemindCandidate[] = partyMeta
    .filter(m => m.khataScore.currentDue > 0 && (m.oldestUnpaidDays ?? 0) >= 1)
    .map(m => {
      const c = customerById.get(m.partyId)!;
      const last = lastSentByParty.get(m.partyId);
      const isRecent = last ? Date.parse(last) >= reminderCutoffMs : false;
      const throttle = canRemind(isRecent ? last : undefined, nowDate);
      return {
        partyId: c.id,
        name: c.name,
        phone: c.phone?.trim() || undefined,
        balance: m.khataScore.currentDue,
        oldestUnpaidDays: m.oldestUnpaidDays ?? 0,
        canRemind: throttle.ok,
        lastRemindedAt: last,
        nextRemindAt: throttle.nextAt,
      };
    })
    .filter(r => r.canRemind)
    .sort((a, b) => b.oldestUnpaidDays - a.oldestUnpaidDays || b.balance - a.balance)
    .slice(0, 3);

  // Current & previous period aggregates
  const curKeys = listDateKeys(input.range.from, input.range.to);
  const prevKeys = listDateKeys(input.range.prevFrom, input.range.prevTo);
  const curDayMap = new Map<string, { cash: number; upi: number; card: number; total: number; given: number; collected: number }>();
  const prevDayMap = new Map<string, { total: number; given: number; collected: number }>();
  for (const k of curKeys) curDayMap.set(k, { cash: 0, upi: 0, card: 0, total: 0, given: 0, collected: 0 });
  for (const k of prevKeys) prevDayMap.set(k, { total: 0, given: 0, collected: 0 });

  let cashCollected = 0, upiCollected = 0, cardCollected = 0, totalCollected = 0, prevTotalCollected = 0;
  let udhaarGiven = 0, prevUdhaarGiven = 0, udhaarCollected = 0, prevUdhaarCollected = 0;

  for (const tx of active) {
    const dk = toIstDateKey(tx.createdAt);
    const col = txCollectedByMode(tx, mode);
    const ug = txUdhaarGiven(tx);
    const uc = tx.kind === 'payment_in' && (mode === 'all' || col.total > 0) ? (mode === 'all' ? tx.total : col.total) : 0;

    const cur = curDayMap.get(dk);
    if (cur) {
      cur.cash += col.cash; cur.upi += col.upi; cur.card += col.card; cur.total += col.total;
      cur.given += ug; cur.collected += uc;
      cashCollected += col.cash; upiCollected += col.upi; cardCollected += col.card; totalCollected += col.total;
      udhaarGiven += ug; udhaarCollected += uc;
    }
    const prev = prevDayMap.get(dk);
    if (prev) {
      prev.total += col.total; prev.given += ug; prev.collected += uc;
      prevTotalCollected += col.total; prevUdhaarGiven += ug; prevUdhaarCollected += uc;
    }
  }

  const curBuckets = bucketKeys(curKeys, input.range.groupBy);
  const prevBuckets = bucketKeys(prevKeys, input.range.groupBy);

  const collectionTrend: CustomerCollectionPoint[] = curBuckets.map((b, idx) => {
    let cash = 0, upi = 0, card = 0, total = 0, prevTotal = 0;
    for (const k of b.keys) {
      const d = curDayMap.get(k);
      if (d) { cash += d.cash; upi += d.upi; card += d.card; total += d.total; }
    }
    for (const k of prevBuckets[idx]?.keys ?? []) prevTotal += prevDayMap.get(k)?.total ?? 0;
    return { key: b.bucketKey, label: b.label, cash: round2(cash), upi: round2(upi), card: round2(card), total: round2(total), prevTotal: round2(prevTotal) };
  });

  const udhaarFlow: CustomerUdhaarFlowPoint[] = curBuckets.map((b, idx) => {
    let given = 0, collected = 0, prevGiven = 0, prevCollected = 0;
    for (const k of b.keys) {
      const d = curDayMap.get(k);
      if (d) { given += d.given; collected += d.collected; }
    }
    for (const k of prevBuckets[idx]?.keys ?? []) {
      const d = prevDayMap.get(k);
      if (d) { prevGiven += d.given; prevCollected += d.collected; }
    }
    return {
      key: b.bucketKey,
      label: b.label,
      given: round2(given),
      collected: round2(collected),
      prevGiven: round2(prevGiven),
      prevCollected: round2(prevCollected),
    };
  });

  const ageingBuckets = [
    { key: '0-7' as const, label: '0–7 din', amount: round2(b0_7), count: c0_7 },
    { key: '8-30' as const, label: '8–30 din', amount: round2(b8_30), count: c8_30 },
    { key: '30+' as const, label: '30+ din', amount: round2(b30), count: c30 },
  ];

  const topCustomers = partyMeta
    .filter(m => m.khataScore.currentDue > 0)
    .map(m => {
      const c = customerById.get(m.partyId)!;
      return {
        partyId: c.id,
        name: c.name,
        phone: c.phone?.trim() || undefined,
        balance: m.khataScore.currentDue,
        oldestUnpaidDays: m.oldestUnpaidDays,
        khataScore: m.khataScore,
      };
    })
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 10);

  const recoveryPct = udhaarGiven > 0 ? round1((udhaarCollected / udhaarGiven) * 100) : udhaarCollected > 0 ? 100 : 0;
  const prevRecoveryPct = prevUdhaarGiven > 0 ? round1((prevUdhaarCollected / prevUdhaarGiven) * 100) : prevUdhaarCollected > 0 ? 100 : 0;

  // Dynamic one-line Hinglish insights
  const upiShare = totalCollected > 0 ? Math.round((upiCollected / totalCollected) * 100) : 0;
  const collectionLine =
    totalCollected > 0 && upiShare > 0
      ? `${trendInsight('Collection', totalCollected, prevTotalCollected)} UPI share ${upiShare}%.`
      : trendInsight('Collection', totalCollected, prevTotalCollected);
  const udhaarLine =
    udhaarGiven === 0 && udhaarCollected === 0
      ? 'Is period me koi udhaar entry nahi hui.'
      : udhaarCollected >= udhaarGiven
        ? `Vasuli tez hai: ${inr(udhaarCollected)} wapas aaya vs ${inr(udhaarGiven)} diya.`
        : `Naya udhaar zyada diya: ${inr(udhaarGiven)} diya, ${inr(udhaarCollected)} wapas aaya.`;
  const ageingLine =
    b30 > 0
      ? `${inr(b30)} udhaar 30+ din purana hai (${c30} customer) — yaad dilao!`
      : totalReceivable > 0
        ? `Badhiya! Koi bhi udhaar 30+ din purana nahi hai.`
        : 'Abhi kisi customer par udhaar baaki nahi hai.';
  const topLine = topCustomers[0]
    ? `${topCustomers[0].name} par sabse zyada ${inr(topCustomers[0].balance)} baaki (${totalReceivable > 0 ? Math.round((topCustomers[0].balance / totalReceivable) * 100) : 0}% of total).`
    : 'Abhi koi top due customer nahi hai.';

  return {
    range: input.range,
    tiles: {
      totalReceivable: round2(totalReceivable),
      udhaarGiven: round2(udhaarGiven),
      prevUdhaarGiven: round2(prevUdhaarGiven),
      udhaarGivenDeltaPct: pctDelta(udhaarGiven, prevUdhaarGiven),
      udhaarCollected: round2(udhaarCollected),
      prevUdhaarCollected: round2(prevUdhaarCollected),
      udhaarCollectedDeltaPct: pctDelta(udhaarCollected, prevUdhaarCollected),
      cashCollected: round2(cashCollected),
      upiCollected: round2(upiCollected),
      cardCollected: round2(cardCollected),
      totalCollected: round2(totalCollected),
      prevTotalCollected: round2(prevTotalCollected),
      totalCollectedDeltaPct: pctDelta(totalCollected, prevTotalCollected),
      recoveryPct,
      prevRecoveryPct,
      recoveryDeltaPts: prevUdhaarGiven > 0 || udhaarGiven > 0 ? round1(recoveryPct - prevRecoveryPct) : null,
      overdue30Amount: round2(b30),
      overdue30Count: c30,
    },
    remindToday,
    collectionTrend,
    udhaarFlow,
    ageingBuckets,
    topCustomers,
    insights: {
      collection: collectionLine,
      udhaarFlow: udhaarLine,
      ageing: ageingLine,
      topCustomers: topLine,
    },
    partyMeta,
  };
}

// ---------------------------------------------------------------------------
// Supplier Page Insights & 7-Day Cash-Flow Forecast
// ---------------------------------------------------------------------------

export interface SupplierPriceAlert {
  itemId: string;
  itemName: string;
  unit: string;
  supplierId?: string;
  supplierName: string;
  previousPrice: number;
  newPrice: number;
  changePct: number;
  at: string;
  message: string; // e.g. "Sharma: Sugar ₹42 → ₹45, +7.1%"
}

export interface SupplierPayScheduleRow {
  supplierId: string;
  supplierName: string;
  phone?: string;
  due: number;
  oldestBillDays: number;
  billCount: number;
  dueThisWeek: boolean;
}

export interface CashFlowDayPoint {
  date: string;
  label: string;
  expectedIn: number;
  dueOut: number;
  net: number;
}

export interface CashFlowForecast {
  days: CashFlowDayPoint[];
  totalExpectedIn: number;
  totalDueOut: number;
  shortfall: number;
  hasShortfall: boolean;
  summary: string;
}

export interface SupplierInsightsResult {
  range: ResolvedDateRange;
  tiles: {
    totalPayable: number;
    dueThisWeekAmount: number;
    dueThisWeekNames: string[];
    purchasesTotal: number;
    prevPurchasesTotal: number;
    purchasesDeltaPct: number | null;
    priceRiseCount: number;
  };
  paySchedule: SupplierPayScheduleRow[];
  priceAlerts: SupplierPriceAlert[];
  reorderDue: ReorderDueItem[];
  pendingOrders: InsightPendingOrder[];
  spendBySupplier: { supplierId: string; supplierName: string; spend: number; paid: number; due: number; prevSpend: number; billCount: number }[];
  buyPriceHistory: (Omit<ItemPriceHistorySeries, 'points'> & {
    points: (ItemPriceHistorySeries['points'][number] & { isRise: boolean; deltaPct: number | null })[];
  })[];
  paidVsDueTrend: { key: string; label: string; paid: number; purchases: number; prevPaid: number; runningDue: number }[];
  cashFlowForecast: CashFlowForecast;
  insights: {
    spend: string;
    prices: string;
    paidVsDue: string;
    cashFlow: string;
  };
  items: { id: string; name: string; unit: string }[];
  suppliers: { id: string; name: string; phone?: string }[];
}

/** 7-day cash flow forecast: expected customer repayments (from FIFO avgRepayDays habits) vs due supplier payables. */
export function computeCashFlowForecast(
  parties: AnalyticsParty[],
  transactions: AnalyticsTx[],
  now: Date | string = new Date(),
): CashFlowForecast {
  const nowDate = typeof now === 'string' ? new Date(now) : now;
  const nowMs = nowDate.getTime();
  const today = toIstDateKey(nowDate);
  const days: CashFlowDayPoint[] = Array.from({ length: 7 }, (_, i) => {
    const dt = addDaysKey(today, i);
    return { date: dt, label: i === 0 ? 'Aaj' : i === 1 ? 'Kal' : shortDate(dt), expectedIn: 0, dueOut: 0, net: 0 };
  });

  // Expected IN: spread open customer dues based on each customer's repayment speed habit.
  const customers = parties.filter(p => p.type === 'customer');
  for (const c of customers) {
    const ks = computeKhataScore(c, transactions, nowDate);
    if (ks.currentDue <= 0) continue;
    // Estimate expected repayment day offset (1..14 days); fast payers land inside next 7 days.
    const habitDays = ks.avgRepayDays !== null ? Math.max(1, Math.round(ks.avgRepayDays)) : 10;
    const age = ks.oldestUnpaidDays ?? 0;
    const remaining = habitDays - age;
    // Overdue or due soon: distribute probabilistically (60% within next 7 days if overdue; 100% on expected day if within 0..6)
    if (remaining >= 0 && remaining < 7) {
      const confidence = ks.repaymentCount >= 2 ? 0.75 : 0.4;
      days[remaining].expectedIn += ks.currentDue * confidence;
    } else if (remaining < 0) {
      // Overdue: spread conservatively over days 1..4 (50% recovery expectation)
      const expected = ks.currentDue * (ks.band === 'risk' ? 0.25 : 0.5);
      for (let i = 1; i <= 4; i++) days[i].expectedIn += expected / 4;
    }
  }

  // Due OUT: unpaid supplier bills (assumed 7-day standard kirana credit term).
  const suppliers = parties.filter(p => p.type === 'supplier');
  for (const s of suppliers) {
    const events = transactions
      .filter(tx => tx.status === 'active' && tx.partyId === s.id && (tx.kind === 'purchase' || tx.kind === 'payment_out'))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const bills: { atMs: number; remaining: number }[] = [];
    for (const tx of events) {
      if (tx.kind === 'purchase' && tx.total > 0) bills.push({ atMs: Date.parse(tx.createdAt), remaining: tx.total });
      else if (tx.kind === 'payment_out' && tx.total > 0) {
        let left = tx.total;
        for (const b of bills) {
          if (left <= 0) break;
          const pay = Math.min(b.remaining, left);
          b.remaining = round2(b.remaining - pay);
          left = round2(left - pay);
        }
      }
    }
    for (const b of bills) {
      if (b.remaining <= 0.01) continue;
      const dueMs = b.atMs + 7 * DAY_MS;
      const offset = Math.floor((dueMs - nowMs) / DAY_MS);
      if (offset <= 0) days[0].dueOut += b.remaining;
      else if (offset < 7) days[offset].dueOut += b.remaining;
    }
  }

  let totalExpectedIn = 0;
  let totalDueOut = 0;
  for (const d of days) {
    d.expectedIn = round2(d.expectedIn);
    d.dueOut = round2(d.dueOut);
    d.net = round2(d.expectedIn - d.dueOut);
    totalExpectedIn += d.expectedIn;
    totalDueOut += d.dueOut;
  }
  totalExpectedIn = round2(totalExpectedIn);
  totalDueOut = round2(totalDueOut);
  const shortfall = round2(Math.max(0, totalDueOut - totalExpectedIn));
  const hasShortfall = shortfall > 0;
  const summary = hasShortfall
    ? `Dhyan do: agle 7 din me ${inr(shortfall)} kam pad sakta hai (${inr(totalExpectedIn)} aane ki umeed vs ${inr(totalDueOut)} dena hai).`
    : totalDueOut > 0
      ? `Theek hai: ${inr(totalExpectedIn)} aane ki umeed hai vs ${inr(totalDueOut)} dena hai.`
      : 'Agle 7 din me koi bada supplier payment due nahi hai.';

  return { days, totalExpectedIn, totalDueOut, shortfall, hasShortfall, summary };
}

export function computeSupplierInsights(input: {
  parties: AnalyticsParty[];
  transactions: AnalyticsTx[];
  priceHistory: AnalyticsPricePoint[];
  reorderDue?: ReorderDueItem[];
  pendingOrders?: InsightPendingOrder[];
  range: ResolvedDateRange;
  supplierId?: string;
  itemId?: string;
  now?: Date | string;
}): SupplierInsightsResult {
  const nowDate = typeof input.now === 'string' ? new Date(input.now) : (input.now ?? new Date());
  const nowMs = nowDate.getTime();
  const suppliers = input.parties.filter(p => p.type === 'supplier');
  const supplierById = new Map(suppliers.map(s => [s.id, s]));
  const selectedSupplier = input.supplierId && input.supplierId !== 'all' ? input.supplierId : undefined;
  const selectedItem = input.itemId && input.itemId !== 'all' ? input.itemId : undefined;

  const activeAll = input.transactions.filter(tx => tx.status === 'active');
  const supTxs = activeAll.filter(tx => (tx.kind === 'purchase' || tx.kind === 'payment_out') && tx.partyId && supplierById.has(tx.partyId) && (!selectedSupplier || tx.partyId === selectedSupplier));

  // Pay schedule + total payable + "Is hafte dena hai" (bills >= 0d overdue or due within 7 days)
  const paySchedule: SupplierPayScheduleRow[] = [];
  let totalPayable = 0;
  let dueThisWeekAmount = 0;
  const dueThisWeekNames: string[] = [];

  for (const s of suppliers) {
    if (selectedSupplier && s.id !== selectedSupplier) continue;
    const events = supTxs
      .filter(tx => tx.partyId === s.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const bills: { atMs: number; remaining: number }[] = [];
    let paid = 0;
    let purchased = 0;
    let billCount = 0;
    for (const tx of events) {
      if (tx.kind === 'purchase') {
        purchased += tx.total;
        billCount++;
        bills.push({ atMs: Date.parse(tx.createdAt), remaining: tx.total });
      } else if (tx.kind === 'payment_out') {
        paid += tx.total;
        let left = tx.total;
        for (const b of bills) {
          if (left <= 0) break;
          const pay = Math.min(b.remaining, left);
          b.remaining = round2(b.remaining - pay);
          left = round2(left - pay);
        }
      }
    }
    const due = round2(Math.max(0, purchased - paid));
    if (due > 0) {
      const openBills = bills.filter(b => b.remaining > 0.01);
      const oldestMs = openBills.length ? Math.min(...openBills.map(b => b.atMs)) : nowMs;
      const oldestBillDays = Math.max(0, Math.floor((nowMs - oldestMs) / DAY_MS));
      // 7-day standard term: due this week if any bill is within 7 days of its due date or already overdue.
      const dueThisWeekAmt = openBills.filter(b => nowMs >= b.atMs).reduce((acc, b) => acc + b.remaining, 0);
      totalPayable += due;
      if (dueThisWeekAmt > 0) {
        dueThisWeekAmount += dueThisWeekAmt;
        dueThisWeekNames.push(s.name);
      }
      paySchedule.push({
        supplierId: s.id,
        supplierName: s.name,
        phone: s.phone?.trim() || undefined,
        due,
        oldestBillDays,
        billCount,
        dueThisWeek: dueThisWeekAmt > 0,
      });
    }
  }
  paySchedule.sort((a, b) => b.oldestBillDays - a.oldestBillDays || b.due - a.due);

  // Range spend, paid, previous period comparison
  const curKeys = listDateKeys(input.range.from, input.range.to);
  const prevKeys = listDateKeys(input.range.prevFrom, input.range.prevTo);
  const curDayMap = new Map<string, { paid: number; purchases: number }>();
  const prevDayMap = new Map<string, { paid: number; purchases: number }>();
  for (const k of curKeys) curDayMap.set(k, { paid: 0, purchases: 0 });
  for (const k of prevKeys) prevDayMap.set(k, { paid: 0, purchases: 0 });

  let purchasesTotal = 0;
  let prevPurchasesTotal = 0;
  const spendMap = new Map<string, { spend: number; paid: number; prevSpend: number; billCount: number }>();
  for (const s of suppliers) spendMap.set(s.id, { spend: 0, paid: 0, prevSpend: 0, billCount: 0 });

  for (const tx of supTxs) {
    const dk = toIstDateKey(tx.createdAt);
    const sp = spendMap.get(tx.partyId!);
    const cur = curDayMap.get(dk);
    if (cur) {
      if (tx.kind === 'purchase') {
        cur.purchases += tx.total; purchasesTotal += tx.total;
        if (sp) { sp.spend += tx.total; sp.billCount++; }
      } else {
        cur.paid += tx.total;
        if (sp) sp.paid += tx.total;
      }
    }
    const prev = prevDayMap.get(dk);
    if (prev) {
      if (tx.kind === 'purchase') {
        prev.purchases += tx.total; prevPurchasesTotal += tx.total;
        if (sp) sp.prevSpend += tx.total;
      } else {
        prev.paid += tx.total;
      }
    }
  }

  const payById = new Map(paySchedule.map(r => [r.supplierId, r.due]));
  const spendBySupplier = suppliers
    .filter(s => !selectedSupplier || s.id === selectedSupplier)
    .map(s => {
      const m = spendMap.get(s.id)!;
      return {
        supplierId: s.id,
        supplierName: s.name,
        spend: round2(m.spend),
        paid: round2(m.paid),
        due: payById.get(s.id) ?? 0,
        prevSpend: round2(m.prevSpend),
        billCount: m.billCount,
      };
    })
    .filter(r => r.spend > 0 || r.due > 0 || r.prevSpend > 0)
    .sort((a, b) => b.spend - a.spend || b.due - a.due);

  // Paid vs due trend (auto-grouped by range)
  const curBuckets = bucketKeys(curKeys, input.range.groupBy);
  const prevBuckets = bucketKeys(prevKeys, input.range.groupBy);
  let runningDue = Math.max(0, round2(totalPayable - supTxs.filter(tx => toIstDateKey(tx.createdAt) >= input.range.from && toIstDateKey(tx.createdAt) <= input.range.to).reduce((acc, tx) => acc + (tx.kind === 'purchase' ? tx.total : -tx.total), 0)));
  const paidVsDueTrend = curBuckets.map((b, idx) => {
    let paid = 0, purchases = 0, prevPaid = 0;
    for (const k of b.keys) {
      const d = curDayMap.get(k);
      if (d) { paid += d.paid; purchases += d.purchases; }
    }
    for (const k of prevBuckets[idx]?.keys ?? []) prevPaid += prevDayMap.get(k)?.paid ?? 0;
    runningDue = Math.max(0, round2(runningDue + purchases - paid));
    return { key: b.bucketKey, label: b.label, paid: round2(paid), purchases: round2(purchases), prevPaid: round2(prevPaid), runningDue };
  });

  // Buy price history + "Price badha" alerts (filtered by supplierId / itemId)
  const filteredPrices = input.priceHistory.filter(ph => {
    if (ph.side !== 'buy' || !(ph.price > 0)) return false;
    if (selectedSupplier && ph.supplierId && ph.supplierId !== selectedSupplier) return false;
    if (selectedItem && ph.itemId !== selectedItem) return false;
    return true;
  });

  const rawPriceSeries = computeBuyPriceHistory(filteredPrices);
  const buyPriceHistory = rawPriceSeries.map(series => ({
    ...series,
    points: series.points.map((pt, i) => {
      const prev = i > 0 ? series.points[i - 1].price : null;
      const deltaPct = prev && prev > 0 ? round1(((pt.price - prev) / prev) * 100) : null;
      return { ...pt, isRise: deltaPct !== null && deltaPct > 0, deltaPct };
    }),
  }));

  const priceAlerts: SupplierPriceAlert[] = [];
  for (const s of buyPriceHistory) {
    if (s.points.length < 2) continue;
    const latest = s.points[s.points.length - 1];
    const prev = s.points[s.points.length - 2];
    const dk = toIstDateKey(latest.at);
    if (latest.price > prev.price && (dk >= input.range.from || input.range.days >= 30)) {
      const changePct = round1(((latest.price - prev.price) / prev.price) * 100);
      const supName = latest.supplierName ?? 'Supplier';
      const shortSup = supName.split(' ')[0];
      priceAlerts.push({
        itemId: s.itemId,
        itemName: s.itemName,
        unit: s.unit,
        supplierName: supName,
        previousPrice: prev.price,
        newPrice: latest.price,
        changePct,
        at: latest.at,
        message: `${shortSup}: ${s.itemName} ${inr(prev.price)} → ${inr(latest.price)}, +${changePct}%`,
      });
    }
  }
  priceAlerts.sort((a, b) => b.changePct - a.changePct);

  const cashFlowForecast = computeCashFlowForecast(input.parties, activeAll, nowDate);

  // Filter items list from price history
  const itemMap = new Map<string, { id: string; name: string; unit: string }>();
  for (const ph of input.priceHistory) {
    if (!itemMap.has(ph.itemId)) itemMap.set(ph.itemId, { id: ph.itemId, name: ph.itemName, unit: ph.unit });
  }

  const spendLine = spendBySupplier[0]
    ? `${spendBySupplier[0].supplierName} se sabse zyada maal aaya (${inr(spendBySupplier[0].spend)}). ${trendInsight('Purchase', purchasesTotal, prevPurchasesTotal)}`
    : 'Is period me koi supplier purchase nahi hui.';
  const pricesLine = priceAlerts[0]
    ? `${priceAlerts.length} item me bhav badha — sabse zyada ${priceAlerts[0].itemName} (+${priceAlerts[0].changePct}%).`
    : 'Is period me kisi item ka buy price nahi badha.';
  const paidTotal = paidVsDueTrend.reduce((a, b) => a + b.paid, 0);
  const paidVsDueLine =
    purchasesTotal === 0 && paidTotal === 0
      ? 'Is period me koi bill ya payment nahi hua.'
      : `${inr(paidTotal)} payment diya vs ${inr(purchasesTotal)} ka maal aaya.`;

  return {
    range: input.range,
    tiles: {
      totalPayable: round2(totalPayable),
      dueThisWeekAmount: round2(dueThisWeekAmount),
      dueThisWeekNames,
      purchasesTotal: round2(purchasesTotal),
      prevPurchasesTotal: round2(prevPurchasesTotal),
      purchasesDeltaPct: pctDelta(purchasesTotal, prevPurchasesTotal),
      priceRiseCount: priceAlerts.length,
    },
    paySchedule,
    priceAlerts,
    reorderDue: input.reorderDue ?? [],
    pendingOrders: selectedSupplier
      ? (input.pendingOrders ?? []).filter(o => o.supplierId === selectedSupplier)
      : (input.pendingOrders ?? []),
    spendBySupplier,
    buyPriceHistory,
    paidVsDueTrend,
    cashFlowForecast,
    insights: {
      spend: spendLine,
      prices: pricesLine,
      paidVsDue: paidVsDueLine,
      cashFlow: cashFlowForecast.summary,
    },
    items: [...itemMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
    suppliers: suppliers.map(s => ({ id: s.id, name: s.name, phone: s.phone?.trim() || undefined })),
  };
}

// ---------------------------------------------------------------------------
// Party Detail Screen Insights (Customer or Supplier)
// ---------------------------------------------------------------------------

export interface PartyDetailInsightsResult {
  partyId: string;
  partyName: string;
  partyType: 'customer' | 'supplier';
  balance: number;
  creditLimit: number | null;
  creditLimitPct: number | null;
  avgRepayDays: number | null;
  khataScore: KhataScoreResult | null;
  scoreReason: string;
  balanceSeries: { date: string; label: string; balance: number }[];
  totalGivenOrBought: number;
  totalPaid: number;
}

export function computePartyDetailInsights(input: {
  party: AnalyticsParty;
  transactions: AnalyticsTx[];
  now?: Date | string;
}): PartyDetailInsightsResult {
  const nowDate = typeof input.now === 'string' ? new Date(input.now) : (input.now ?? new Date());
  const events = input.transactions
    .filter(tx => tx.status === 'active' && tx.partyId === input.party.id)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  let running = 0;
  let totalGivenOrBought = 0;
  let totalPaid = 0;
  const byDay = new Map<string, number>();

  for (const tx of events) {
    if (input.party.type === 'customer') {
      if (tx.kind === 'sale') {
        const u = txUdhaarGiven(tx);
        running = round2(running + u);
        totalGivenOrBought = round2(totalGivenOrBought + u);
      } else if (tx.kind === 'payment_in') {
        running = round2(running - tx.total);
        totalPaid = round2(totalPaid + tx.total);
      }
    } else {
      if (tx.kind === 'purchase') {
        running = round2(running + tx.total);
        totalGivenOrBought = round2(totalGivenOrBought + tx.total);
      } else if (tx.kind === 'payment_out') {
        running = round2(running - tx.total);
        totalPaid = round2(totalPaid + tx.total);
      }
    }
    byDay.set(toIstDateKey(tx.createdAt), running);
  }

  const balanceSeries = [...byDay.entries()].slice(-30).map(([date, balance]) => ({
    date,
    label: shortDate(date),
    balance: Math.max(0, round2(balance)),
  }));

  const khataScore = input.party.type === 'customer' ? computeKhataScore(input.party, input.transactions, nowDate) : null;
  let scoreReason = '';
  if (khataScore) {
    if (khataScore.band === 'none') {
      scoreReason = 'Abhi koi udhaar history nahi hai.';
    } else if (khataScore.band === 'new') {
      scoreReason = `Naya customer (${khataScore.repaymentCount} payment dekha gaya hai).`;
    } else if (khataScore.oldestUnpaidDays !== null && khataScore.oldestUnpaidDays > 30) {
      scoreReason = `${khataScore.oldestUnpaidDays} din se udhaar baaki hai — jaldi follow-up karo.`;
    } else if (khataScore.avgRepayDays !== null) {
      scoreReason = `~${Math.max(1, Math.round(khataScore.avgRepayDays))} din me chukata hai (${Math.round(khataScore.repaidRatio * 100)}% repaid).`;
    } else {
      scoreReason = `${Math.round(khataScore.repaidRatio * 100)}% udhaar wapas aaya.`;
    }
  } else {
    scoreReason = running > 0 ? `Kul ${inr(running)} dena baaki hai.` : 'Sab hisaab clear hai.';
  }

  const limit = input.party.creditLimit && input.party.creditLimit > 0 ? input.party.creditLimit : null;
  const creditLimitPct = limit && running > 0 ? Math.round((running / limit) * 100) : limit ? 0 : null;

  return {
    partyId: input.party.id,
    partyName: input.party.name,
    partyType: input.party.type,
    balance: round2(running),
    creditLimit: limit,
    creditLimitPct,
    avgRepayDays: khataScore?.avgRepayDays ?? null,
    khataScore,
    scoreReason,
    balanceSeries,
    totalGivenOrBought,
    totalPaid,
  };
}
