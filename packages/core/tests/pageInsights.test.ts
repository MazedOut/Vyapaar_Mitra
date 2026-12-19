import { describe, expect, it } from 'vitest';
import {
  computeCashFlowForecast,
  computeCustomerInsights,
  computePartyDetailInsights,
  computeSupplierInsights,
  pctDelta,
  resolveDateRange,
  toCsv,
  type AnalyticsParty,
  type AnalyticsPricePoint,
  type AnalyticsTx,
} from '../src/index';

const NOW = new Date('2026-12-19T06:00:00Z'); // IST 11:30 AM
const iso = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();

const PARTIES: AnalyticsParty[] = [
  { id: 'c1', name: 'Ramesh Patel', type: 'customer', phone: '919800000001', creditLimit: 2000 },
  { id: 'c2', name: 'Suresh Shah', type: 'customer', phone: '919800000002', creditLimit: 3000 },
  { id: 'c3', name: 'Anita NoPhone', type: 'customer', creditLimit: 1500 },
  { id: 'c4', name: 'Neha New', type: 'customer', phone: '919800000004' },
  { id: 's1', name: 'Sharma Traders', type: 'supplier', phone: '919800000101' },
  { id: 's2', name: 'Patel Wholesale', type: 'supplier', phone: '919800000102' },
];

const TXS: AnalyticsTx[] = [
  // c1: 35d overdue lot (₹1,800) + repayment 20d ago (₹300) + recent udhaar (₹400) -> overdue30 + near/over limit (1900/2000 = 95%)
  { id: 't1', kind: 'sale', partyId: 'c1', total: 1800, status: 'active', createdAt: iso(35), splits: [{ method: 'udhaar', amount: 1800 }] },
  { id: 't2', kind: 'payment_in', partyId: 'c1', total: 300, status: 'active', createdAt: iso(20), splits: [{ method: 'upi', amount: 300 }] },
  { id: 't3', kind: 'sale', partyId: 'c1', total: 400, status: 'active', createdAt: iso(5), splits: [{ method: 'udhaar', amount: 400 }] },
  // c2: fast payer (repaid 2x within ~3 days) + previous period UPI sale
  { id: 't4', kind: 'sale', partyId: 'c2', total: 1000, status: 'active', createdAt: iso(40), splits: [{ method: 'udhaar', amount: 1000 }] },
  { id: 't5', kind: 'payment_in', partyId: 'c2', total: 1000, status: 'active', createdAt: iso(37), splits: [{ method: 'cash', amount: 1000 }] },
  { id: 't6', kind: 'sale', partyId: 'c2', total: 800, status: 'active', createdAt: iso(12), splits: [{ method: 'udhaar', amount: 800 }] },
  { id: 't7', kind: 'payment_in', partyId: 'c2', total: 800, status: 'active', createdAt: iso(9), splits: [{ method: 'upi', amount: 800 }] },
  { id: 't8', kind: 'sale', partyId: 'c2', total: 500, status: 'active', createdAt: iso(3), splits: [{ method: 'cash', amount: 200 }, { method: 'upi', amount: 300 }] },
  // c3: no phone, 10d due
  { id: 't9', kind: 'sale', partyId: 'c3', total: 600, status: 'active', createdAt: iso(10), splits: [{ method: 'udhaar', amount: 600 }] },
  // c4: truly new ("Naya") — 1 small recent udhaar, 0 repayments
  { id: 't10', kind: 'sale', partyId: 'c4', total: 200, status: 'active', createdAt: iso(2), splits: [{ method: 'udhaar', amount: 200 }] },
  // Undone sale must NEVER affect metrics
  { id: 't-undone', kind: 'sale', partyId: 'c1', total: 9999, status: 'undone', createdAt: iso(1), splits: [{ method: 'udhaar', amount: 9999 }] },
  // Supplier bills & payments
  { id: 'p1', kind: 'purchase', partyId: 's1', total: 5000, status: 'active', createdAt: iso(40), splits: [] },
  { id: 'po1', kind: 'payment_out', partyId: 's1', total: 5000, status: 'active', createdAt: iso(36), splits: [{ method: 'upi', amount: 5000 }] },
  { id: 'p2', kind: 'purchase', partyId: 's1', total: 6000, status: 'active', createdAt: iso(8), splits: [] },
  { id: 'po2', kind: 'payment_out', partyId: 's1', total: 1000, status: 'active', createdAt: iso(4), splits: [{ method: 'cash', amount: 1000 }] },
  { id: 'p3', kind: 'purchase', partyId: 's2', total: 2500, status: 'active', createdAt: iso(3), splits: [] },
];

const PRICES: AnalyticsPricePoint[] = [
  { itemId: 'i1', itemName: 'Sugar', unit: 'kg', supplierId: 's1', supplierName: 'Sharma Traders', side: 'buy', price: 42, source: 'bill', at: iso(20) },
  { itemId: 'i1', itemName: 'Sugar', unit: 'kg', supplierId: 's1', supplierName: 'Sharma Traders', side: 'buy', price: 45, source: 'bill', at: iso(5) },
];

describe('pageInsights — date ranges, deltas, CSV', () => {
  it('resolves equal-length previous periods and auto-groups >21d by week', () => {
    const r7 = resolveDateRange('7d', undefined, undefined, NOW);
    expect(r7.days).toBe(7);
    expect(r7.groupBy).toBe('day');

    const r30 = resolveDateRange('30d', undefined, undefined, NOW);
    expect(r30.days).toBe(30);
    expect(r30.groupBy).toBe('week');
    expect(r30.prevTo < r30.from).toBe(true);

    expect(pctDelta(120, 100)).toBe(20);
    expect(pctDelta(80, 100)).toBe(-20);
    expect(pctDelta(0, 0)).toBeNull();
  });

  it('escapes commas and quotes in CSV export', () => {
    const csv = toCsv(['Name', 'Note'], [['A, B', 'He said "hi"']]);
    expect(csv).toBe('Name,Note\n"A, B","He said ""hi"""');
  });
});

describe('pageInsights — Customers', () => {
  it('computes tiles, ageing, remindToday (respecting 3-day throttle), and partyMeta', () => {
    const range = resolveDateRange('30d', undefined, undefined, NOW);
    const res = computeCustomerInsights({
      parties: PARTIES,
      transactions: TXS,
      reminders: [{ partyId: 'c1', at: iso(1), status: 'sent' }], // c1 reminded 1d ago -> skipped!
      range,
      now: NOW,
    });

    // Open receivable: c1 (1900) + c3 (600) + c4 (200) = 2700
    expect(res.tiles.totalReceivable).toBe(2700);
    expect(res.tiles.overdue30Amount).toBe(1500);
    expect(res.tiles.overdue30Count).toBe(1);
    expect(res.tiles.cashCollected).toBe(200);
    expect(res.tiles.upiCollected).toBe(1400); // 300 (c1) + 800 (c2) + 300 (c2)

    // c1 was reminded 1d ago, so c3 (10d) and c4 (2d) appear in remindToday
    expect(res.remindToday.some(r => r.partyId === 'c1')).toBe(false);
    expect(res.remindToday[0]?.partyId).toBe('c3');
    expect(res.remindToday[0]?.phone).toBeUndefined();

    // Party metadata flags
    const m1 = res.partyMeta.find(m => m.partyId === 'c1')!;
    const m4 = res.partyMeta.find(m => m.partyId === 'c4')!;
    expect(m1.overdue30).toBe(true);
    expect(m1.nearLimit).toBe(true);
    expect(m4.isNew).toBe(true);
    expect(res.insights.ageing).toMatch(/30\+ din/);
  });

  it('filters collection trend by paymentMode', () => {
    const range = resolveDateRange('30d', undefined, undefined, NOW);
    const upiOnly = computeCustomerInsights({ parties: PARTIES, transactions: TXS, range, paymentMode: 'upi', now: NOW });
    expect(upiOnly.tiles.cashCollected).toBe(0);
    expect(upiOnly.tiles.upiCollected).toBe(1400);
  });
});

describe('pageInsights — Suppliers & Cash-Flow Forecast', () => {
  it('computes tiles, paySchedule, priceAlerts, and supplier filter', () => {
    const range = resolveDateRange('30d', undefined, undefined, NOW);
    const res = computeSupplierInsights({
      parties: PARTIES,
      transactions: TXS,
      priceHistory: PRICES,
      range,
      now: NOW,
    });
    expect(res.tiles.totalPayable).toBe(7500); // s1 5000 + s2 2500
    expect(res.tiles.purchasesTotal).toBe(8500); // 6000 + 2500
    expect(res.tiles.prevPurchasesTotal).toBe(5000);
    expect(res.tiles.purchasesDeltaPct).toBe(70);
    expect(res.tiles.priceRiseCount).toBe(1);
    expect(res.priceAlerts[0].message).toContain('Sharma: Sugar ₹42 → ₹45, +7.1%');
    expect(res.paySchedule[0].supplierId).toBe('s1');
  });

  it('flags shortfall in 7-day cash flow forecast when due out exceeds expected in', () => {
    const forecast = computeCashFlowForecast(PARTIES, TXS, NOW);
    expect(forecast.days).toHaveLength(7);
    expect(forecast.totalDueOut).toBeGreaterThan(forecast.totalExpectedIn);
    expect(forecast.hasShortfall).toBe(true);
    expect(forecast.shortfall).toBeGreaterThan(0);
    expect(forecast.summary).toMatch(/kam pad sakta hai/i);
  });
});

describe('pageInsights — Party Detail', () => {
  it('returns balance series, avg repay days, scoreReason, and creditLimitPct', () => {
    const c2Detail = computePartyDetailInsights({ party: PARTIES[1], transactions: TXS, now: NOW });
    expect(c2Detail.khataScore?.score).not.toBeNull();
    expect(c2Detail.scoreReason).toMatch(/din me chukata hai/);
    expect(c2Detail.balanceSeries.length).toBeGreaterThanOrEqual(2);

    const c1Detail = computePartyDetailInsights({ party: PARTIES[0], transactions: TXS, now: NOW });
    expect(c1Detail.creditLimitPct).toBe(95);
    expect(c1Detail.scoreReason).toMatch(/din se udhaar baaki hai/);
  });
});
