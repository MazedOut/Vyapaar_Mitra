// Unit tests for pure daily summary maths, FIFO udhaar ageing, 30-day trend, buy price rises, and Khata score (beta).
import { describe, expect, it } from 'vitest';
import {
  computeBuyPriceHistory,
  computeBuyPriceRises,
  computeCollectionTrend,
  computeDailySummary,
  computeKhataScore,
  KHATA_MIN_REPAYMENTS,
  KHATA_OVERDUE_DAYS,
  computeSupplierSpend,
  computeUdhaarAgeing,
  formatDailySummaryText,
  type AnalyticsParty,
  type AnalyticsPricePoint,
  type AnalyticsTx,
} from '../src/analytics';

const NOW = '2026-12-19T15:00:00+05:30';
const daysAgoIso = (n: number) => new Date(new Date(NOW).getTime() - n * 86_400_000).toISOString();

const parties: AnalyticsParty[] = [
  { id: 'c-fast', name: 'Fast Ramesh', type: 'customer', creditLimit: 2000 },
  { id: 'c-slow', name: 'Slow Suresh', type: 'customer', creditLimit: 1000 },
  { id: 'c-new', name: 'New Meena', type: 'customer' },
  { id: 's-sharma', name: 'Sharma Traders', type: 'supplier' },
  { id: 's-patel', name: 'Patel Wholesale', type: 'supplier' },
];

describe('computeDailySummary', () => {
  it('sums cash vs UPI, udhaar given vs collected, supplier payments, purchases, ignores undone rows', () => {
    const txs: AnalyticsTx[] = [
      {
        id: 't1',
        kind: 'sale',
        partyId: 'c-fast',
        total: 500,
        status: 'active',
        createdAt: daysAgoIso(0),
        splits: [
          { method: 'cash', amount: 200 },
          { method: 'upi', amount: 150 },
          { method: 'udhaar', amount: 150 },
        ],
      },
      {
        id: 't2',
        kind: 'payment_in',
        partyId: 'c-fast',
        total: 300,
        status: 'active',
        createdAt: daysAgoIso(0),
        splits: [{ method: 'upi', amount: 300 }],
      },
      {
        id: 't3',
        kind: 'payment_out',
        partyId: 's-sharma',
        total: 1200,
        status: 'active',
        createdAt: daysAgoIso(0),
        splits: [{ method: 'cash', amount: 1200 }],
      },
      {
        id: 't4',
        kind: 'purchase',
        partyId: 's-sharma',
        total: 4000,
        status: 'active',
        createdAt: daysAgoIso(0),
        splits: [],
      },
      {
        id: 't5-undone',
        kind: 'sale',
        partyId: 'c-slow',
        total: 9999,
        status: 'undone',
        createdAt: daysAgoIso(0),
        splits: [{ method: 'cash', amount: 9999 }],
      },
      {
        id: 't6-yesterday',
        kind: 'sale',
        partyId: 'c-fast',
        total: 800,
        status: 'active',
        createdAt: daysAgoIso(1),
        splits: [{ method: 'cash', amount: 800 }],
      },
    ];

    const priceHistory: AnalyticsPricePoint[] = [
      { itemId: 'i1', itemName: 'Sugar', unit: 'kg', side: 'buy', price: 40, source: 'bill', at: daysAgoIso(10) },
      { itemId: 'i1', itemName: 'Sugar', unit: 'kg', side: 'buy', price: 44, source: 'bill', at: daysAgoIso(1), supplierName: 'Sharma Traders' },
      { itemId: 'i2', itemName: 'Rice', unit: 'kg', side: 'buy', price: 56, source: 'bill', at: daysAgoIso(12) },
      { itemId: 'i2', itemName: 'Rice', unit: 'kg', side: 'buy', price: 54, source: 'bill', at: daysAgoIso(2) },
    ];

    const sum = computeDailySummary({
      dateIst: '2026-12-19',
      transactions: txs,
      reorderDue: [{ itemId: 'i6', name: 'Maggi', reason: 'khatam' }],
      priceHistory,
    });

    expect(sum.entries).toBe(4);
    expect(sum.cash).toBe(200);
    expect(sum.upi).toBe(450); // 150 sale + 300 payment_in
    expect(sum.total).toBe(650);
    expect(sum.udhaarGiven).toBe(150);
    expect(sum.udhaarCollected).toBe(300);
    expect(sum.supplierPayments).toBe(1200);
    expect(sum.purchasesTotal).toBe(4000);
    expect(sum.reorderDue.map(r => r.name)).toEqual(['Maggi']);
    expect(sum.buyPriceRises).toHaveLength(1);
    expect(sum.buyPriceRises[0]).toMatchObject({ itemName: 'Sugar', previousPrice: 40, newPrice: 44, changePct: 10 });

    const text = formatDailySummaryText(sum, 'Shree Ganesh Kirana');
    expect(text).toContain('Total jama: ₹650');
    expect(text).toContain('Cash ₹200');
    expect(text).toContain('UPI ₹450');
    expect(text).toContain('Maggi');
    expect(text).toContain('Sugar');
  });
});

describe('computeUdhaarAgeing, computeCollectionTrend, computeSupplierSpend, computeBuyPriceHistory', () => {
  it('buckets unpaid FIFO udhaar into 0-7, 8-30, and 30+ days accurately', () => {
    const txs: AnalyticsTx[] = [
      { id: '1', kind: 'sale', partyId: 'c-fast', total: 100, status: 'active', createdAt: daysAgoIso(3), splits: [{ method: 'udhaar', amount: 100 }] },
      { id: '2', kind: 'sale', partyId: 'c-slow', total: 500, status: 'active', createdAt: daysAgoIso(40), splits: [{ method: 'udhaar', amount: 500 }] },
      // Partial payment settles ₹200 of the 40-day lot, leaving ₹300 in 30+ bucket.
      { id: '3', kind: 'payment_in', partyId: 'c-slow', total: 200, status: 'active', createdAt: daysAgoIso(10), splits: [{ method: 'cash', amount: 200 }] },
      { id: '4', kind: 'sale', partyId: 'c-slow', total: 400, status: 'active', createdAt: daysAgoIso(15), splits: [{ method: 'udhaar', amount: 400 }] },
    ];

    const ageing = computeUdhaarAgeing(parties, txs, NOW);
    expect(ageing.buckets.find(b => b.key === '0-7')?.amount).toBe(100);
    expect(ageing.buckets.find(b => b.key === '8-30')?.amount).toBe(400);
    expect(ageing.buckets.find(b => b.key === '30+')?.amount).toBe(300);
    expect(ageing.totalDue).toBe(800);
  });

  it('produces a 30-day trend and supplier spend aggregates', () => {
    const txs: AnalyticsTx[] = [
      { id: 's1', kind: 'sale', partyId: 'c-fast', total: 600, status: 'active', createdAt: daysAgoIso(0), splits: [{ method: 'upi', amount: 600 }] },
      { id: 'p1', kind: 'purchase', partyId: 's-sharma', total: 5000, status: 'active', createdAt: daysAgoIso(5), splits: [] },
      { id: 'po1', kind: 'payment_out', partyId: 's-sharma', total: 2000, status: 'active', createdAt: daysAgoIso(2), splits: [{ method: 'upi', amount: 2000 }] },
      { id: 'p2', kind: 'purchase', partyId: 's-patel', total: 3200, status: 'active', createdAt: daysAgoIso(4), splits: [] },
    ];

    const trend = computeCollectionTrend(txs, 30, NOW);
    expect(trend).toHaveLength(30);
    expect(trend[29].upi).toBe(600);
    expect(trend[29].total).toBe(600);

    const spend = computeSupplierSpend(parties, txs);
    expect(spend[0]).toMatchObject({ supplierId: 's-sharma', totalSpend: 5000, paid: 2000, due: 3000, billCount: 1 });
    expect(spend[1]).toMatchObject({ supplierId: 's-patel', totalSpend: 3200, paid: 0, due: 3200, billCount: 1 });
  });

  it('groups buy price history and computes rises', () => {
    const history: AnalyticsPricePoint[] = [
      { itemId: 'i1', itemName: 'Sugar', unit: 'kg', side: 'buy', price: 40, source: 'bill', at: daysAgoIso(20) },
      { itemId: 'i1', itemName: 'Sugar', unit: 'kg', side: 'buy', price: 45, source: 'bill', at: daysAgoIso(2) },
    ];
    expect(computeBuyPriceRises(history)[0].changePct).toBe(12.5);
    expect(computeBuyPriceHistory(history)[0].points).toHaveLength(2);
  });
});

describe('computeKhataScore (beta)', () => {
  it('scores fast, consistent payers high and slow overdue accounts low', () => {
    const txs: AnalyticsTx[] = [
      // Fast payer: buys and repays within 2 days, twice.
      { id: 'f1', kind: 'sale', partyId: 'c-fast', total: 500, status: 'active', createdAt: daysAgoIso(20), splits: [{ method: 'udhaar', amount: 500 }] },
      { id: 'f2', kind: 'payment_in', partyId: 'c-fast', total: 500, status: 'active', createdAt: daysAgoIso(18), splits: [{ method: 'upi', amount: 500 }] },
      { id: 'f3', kind: 'sale', partyId: 'c-fast', total: 600, status: 'active', createdAt: daysAgoIso(10), splits: [{ method: 'udhaar', amount: 600 }] },
      { id: 'f4', kind: 'payment_in', partyId: 'c-fast', total: 600, status: 'active', createdAt: daysAgoIso(8), splits: [{ method: 'cash', amount: 600 }] },

      // Slow payer: huge unpaid debt 35 days old over credit limit.
      { id: 'sl1', kind: 'sale', partyId: 'c-slow', total: 1500, status: 'active', createdAt: daysAgoIso(35), splits: [{ method: 'udhaar', amount: 1500 }] },
    ];

    const fastScore = computeKhataScore(parties[0], txs, NOW);
    const slowScore = computeKhataScore(parties[1], txs, NOW);
    const newScore = computeKhataScore(parties[2], txs, NOW);

    expect(fastScore.beta).toBe(true);
    expect(fastScore.score).not.toBeNull();
    expect(fastScore.score!).toBeGreaterThanOrEqual(85);
    expect(fastScore.band).toBe('good');
    expect(fastScore.avgRepayDays).toBe(2);

    expect(slowScore.score).not.toBeNull();
    expect(slowScore.score!).toBeLessThan(30);
    expect(slowScore.band).toBe('risk');
    expect(slowScore.oldestUnpaidDays).toBe(35);

    expect(newScore.score).toBeNull();
    expect(newScore.band).toBe('none');
  });
});

describe('computeKhataScore: little history is "new", never "risk"', () => {
  const c: AnalyticsParty = { id: 'c-x', name: 'Naya Grahak', type: 'customer' };
  const udhaar = (id: string, days: number, amount: number): AnalyticsTx =>
    ({ id, kind: 'sale', partyId: 'c-x', total: amount, status: 'active', createdAt: daysAgoIso(days), splits: [{ method: 'udhaar', amount }] });
  const paid = (id: string, days: number, amount: number): AnalyticsTx =>
    ({ id, kind: 'payment_in', partyId: 'c-x', total: amount, status: 'active', createdAt: daysAgoIso(days), splits: [{ method: 'cash', amount }] });

  it('one udhaar last week, nothing repaid yet: new (was 36 = risk)', () => {
    const r = computeKhataScore(c, [udhaar('u1', 10, 400)], NOW);
    expect(r.band).toBe('new');
    expect(r.score).toBeNull();
    expect(r.currentDue).toBe(400);                         // the facts stay visible
    expect(r.oldestUnpaidDays).toBe(10);
  });

  it('several udhaars this week, or a single repayment, is still too little to judge', () => {
    expect(computeKhataScore(c, [udhaar('u1', 6, 200), udhaar('u2', 4, 300), udhaar('u3', 1, 150)], NOW).band).toBe('new');
    expect(computeKhataScore(c, [udhaar('u1', 20, 500), paid('p1', 19, 500)], NOW).band).toBe('new');
  });

  it(`from ${KHATA_MIN_REPAYMENTS} repayments it is scored`, () => {
    const r = computeKhataScore(c, [udhaar('u1', 20, 500), paid('p1', 18, 500), udhaar('u2', 10, 600), paid('p2', 8, 600)], NOW);
    expect(r.score).not.toBeNull();
    expect(r.band).toBe('good');
  });

  it(`unpaid for more than ${KHATA_OVERDUE_DAYS} days is evidence, not newness: scored (risk)`, () => {
    const r = computeKhataScore(c, [udhaar('u1', 35, 1500)], NOW);
    expect(r.band).toBe('risk');
    expect(r.score).not.toBeNull();
  });

  it('a slow payer with history is still risk', () => {
    const r = computeKhataScore(c, [udhaar('u1', 60, 1000), paid('p1', 20, 200), paid('p2', 5, 100), udhaar('u2', 25, 800)], NOW);
    expect(r.band).toBe('risk');
  });
});
