// Unit tests for v1.3 core features: spoken dates, smart reorder gaps/standing/45-day inactive,
// order edits & bill matching, 3-day reminder throttle, local Q&A builders, and credit limit intent.
import { describe, expect, it } from 'vitest';
import {
  answerDuesTotal,
  answerPrice,
  answerPurchases,
  answerSales,
  answerTopDebtor,
  applyOrderChanges,
  canRemind,
  demoMemory,
  dueItems,
  inactiveItems,
  matchOrder,
  orderMessage,
  reminderText,
  supplierPrices,
  takeSpokenDate,
  understand,
  waLink,
  normalize,
  type PurchaseRecord,
} from '../src';

const NOW = new Date('2026-12-19T12:00:00+05:30');
const daysAgoIso = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe('Spoken dates (Item D)', () => {
  it('parses kal, parson, somvar, and 15 tarikh into past IST dates without future leakage', () => {
    const kal = takeSpokenDate(normalize('kal Ramesh ne 500 diye').tokens, NOW);
    expect(kal.daysAgo).toBe(1);
    expect(kal.tokens.map(t => t.t)).not.toContain('kal');

    const parso = takeSpokenDate(normalize('parson Sharma ko 1000 payment').tokens, NOW);
    expect(parso.daysAgo).toBe(2);

    // 2026-12-19 is Saturday -> latest Monday (somvar) is 5 days ago (2026-12-14).
    const somvar = takeSpokenDate(normalize('somvar ko Suresh ne 200 diye').tokens, NOW);
    expect(somvar.daysAgo).toBe(5);

    const t15 = takeSpokenDate(normalize('15 tarikh ko Ramesh ne 300 diye').tokens, NOW);
    expect(t15.daysAgo).toBe(4);
  });

  it('sets Envelope.at on understand() for spoken dates', () => {
    const env = understand('kal Ramesh ko 2 kilo cheeni udhaar', demoMemory, { now: NOW });
    expect(env.action.intent).toBe('sale');
    expect(env.at?.startsWith('2026-12-18')).toBe(true);
  });
});

describe('Smart reorder, standing orders, 45-day inactive, order edits & matching (Item A)', () => {
  const purchases: PurchaseRecord[] = [
    {
      id: 'p1',
      at: daysAgoIso(18),
      supplierId: 's1',
      supplierName: 'Sharma Traders',
      total: 840,
      lines: [{ itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg', unitPrice: 42, amount: 840 }],
    },
    {
      id: 'p2',
      at: daysAgoIso(12),
      supplierId: 's1',
      supplierName: 'Sharma Traders',
      total: 840,
      lines: [{ itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg', unitPrice: 42, amount: 840 }],
    },
    {
      id: 'p3',
      at: daysAgoIso(6),
      supplierId: 's2',
      supplierName: 'Patel Wholesale',
      total: 800,
      lines: [{ itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg', unitPrice: 40, amount: 800 }],
    },
  ];

  it('learns 6-day reorder gap, nudges "X mangwani hai?", respects khatam, standing & inactive', () => {
    const due = dueItems(
      demoMemory,
      purchases,
      [{ itemId: 'i6', at: daysAgoIso(1) }],
      NOW,
      {
        standing: [{ id: 'st1', itemId: 'i9', qty: 10, unit: 'l', everyDays: 1, active: true }],
        inactive: new Set(['i10']),
      },
    );

    const sugar = due.find(d => d.itemId === 'i1');
    expect(sugar?.reason).toBe('gap');
    expect(sugar?.gapDays).toBe(6);
    expect(sugar?.nudge).toMatch(/mangwani hai\?$/);

    const maggi = due.find(d => d.itemId === 'i6');
    expect(maggi?.reason).toBe('khatam');

    const milk = due.find(d => d.itemId === 'i9');
    expect(milk?.reason).toBe('standing');

    expect(due.find(d => d.itemId === 'i10')).toBeUndefined();
  });

  it('marks items unused for 45+ days as inactive', () => {
    const lastUsed = new Map([['i1', daysAgoIso(2)], ['i2', daysAgoIso(50)]]);
    const set = inactiveItems(
      [
        { id: 'i1', createdAt: daysAgoIso(90) },
        { id: 'i2', createdAt: daysAgoIso(90) },
        { id: 'i3', createdAt: daysAgoIso(60) }, // never used, old
      ],
      lastUsed,
      NOW,
      45,
    );
    expect(set.has('i1')).toBe(false);
    expect(set.has('i2')).toBe(true);
    expect(set.has('i3')).toBe(true);
  });

  it('applies voice edits to order draft and matches scanned bill against pending order', () => {
    const edited = applyOrderChanges(
      [
        { itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg' },
        { itemId: 'i3', name: 'Wheat flour', qty: 10, unit: 'kg' },
      ],
      [
        { op: 'remove', item: { id: 'i3', name: 'Wheat flour' } },
        { op: 'add', item: { id: 'i1', name: 'Sugar' }, qty: 5, unit: 'kg' },
        { op: 'add', item: { id: 'i4', name: 'Toor dal' }, qty: 10, unit: 'kg' },
      ],
      demoMemory,
    );
    expect(edited.map(l => [l.name, l.qty, l.unit])).toEqual([
      ['Sugar', 25, 'kg'],
      ['Toor dal', 10, 'kg'],
    ]);

    const match = matchOrder(edited, [
      { itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg' },
      { itemId: 'i6', name: 'Maggi', qty: 24, unit: 'pkt' },
    ], demoMemory, 'ord-1');
    expect(match.complete).toBe(false);
    expect(match.missing.map(m => m.name)).toEqual(['Toor dal']);
    expect(match.qtyDiff[0]).toMatchObject({ name: 'Sugar', ordered: 25, got: 20 });
    expect(match.extra.map(e => e.name)).toEqual(['Maggi']);

    const wa = waLink('9800000101', orderMessage('Shree Ganesh Kirana', 'Sharma Traders', edited));
    expect(wa.startsWith('https://wa.me/919800000101?text=')).toBe(true);
  });

  it('compares supplier prices cheapest first', () => {
    const cmp = supplierPrices(purchases, 'i1');
    expect(cmp[0]).toMatchObject({ supplierName: 'Patel Wholesale', unitPrice: 40 });
    expect(cmp[1]).toMatchObject({ supplierName: 'Sharma Traders', unitPrice: 42 });
  });
});

describe('Reminders 3-day throttle & local Q&A builders (Items B & C)', () => {
  it('throttles repeat reminders within 3 days and builds WhatsApp + UPI link', () => {
    expect(canRemind(undefined, NOW).ok).toBe(true);
    expect(canRemind(daysAgoIso(1), NOW).ok).toBe(false);
    expect(canRemind(daysAgoIso(4), NOW).ok).toBe(true);

    const rem = reminderText('Shree Ganesh Kirana', 'Ramesh Patel', 1240, 'ganeshkirana@upi');
    expect(rem.upi).toContain('upi://pay?');
    expect(rem.text).toContain('1,240');
  });

  it('answers dues, top debtor, purchases, sales, and price locally', () => {
    const balances = [
      { id: 'c1', name: 'Ramesh Patel', type: 'customer' as const, balance: 1240, oldestDue: daysAgoIso(5) },
      { id: 'c2', name: 'Suresh Shah', type: 'customer' as const, balance: 500, oldestDue: daysAgoIso(2) },
      { id: 's1', name: 'Sharma Traders', type: 'supplier' as const, balance: 4000 },
    ];
    expect(answerDuesTotal(balances)).toContain('1,740');
    expect(answerTopDebtor(balances, NOW)).toContain('Ramesh Patel');
    expect(answerPurchases([], 'week', NOW)).toContain('koi kharidi nahi');
    expect(answerSales([{ date: '2026-12-19', total: 500, upi: 300, cash: 200, card: 0, udhaarGiven: 100, udhaarBack: 0, entries: 2 }], 'today')).toContain('500');
    expect(answerPrice({ id: 'i1', name: 'Sugar' }, demoMemory.items[0], [])).toContain('45');
  });
});
