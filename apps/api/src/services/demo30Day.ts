// Rich deterministic 60-day demo dataset for DATA_MODE=demo + DEMO_30DAY=1 (used on web 5176 / api 8790).
// Mirrors scripts/seed-demo.ts spirit without touching the live Supabase shop or unit-test mock seeds.
import {
  demoMemory,
  type AnalyticsPricePoint,
  type AnalyticsTx,
  type DataPort,
  type Envelope,
  type InsightPendingOrder,
  type InsightReminderLog,
  type ReorderDueItem,
} from '@vyapaar/core';

const DAY_MS = 86_400_000;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RichDemoBundle {
  data: DataPort;
  priceHistory: AnalyticsPricePoint[];
  reorderDue: ReorderDueItem[];
  pendingOrders: InsightPendingOrder[];
  reminders: InsightReminderLog[];
  extraTransactions: AnalyticsTx[];
}

const isoDaysAgo = (nowMs: number, daysAgo: number, hourOffset = 10) => {
  const d = new Date(nowMs - daysAgo * DAY_MS);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
};

export async function seedRichDemoData(data: DataPort, now = new Date()): Promise<RichDemoBundle> {
  const nowMs = now.getTime();
  const rng = mulberry32(20261219);
  const mem = await data.loadMemory();

  // Enrich parties with realistic mix: overdue 30+, near/over limit, no-phone customer, truly new customer, 3rd supplier
  const ramesh = mem.parties.find(p => p.id === 'c1');
  if (ramesh) ramesh.creditLimit = 3500;
  const suresh = mem.parties.find(p => p.id === 'c2');
  if (suresh) suresh.creditLimit = 2500;
  const meena = mem.parties.find(p => p.id === 'c3');
  if (meena) meena.creditLimit = 1500;
  const kamla = mem.parties.find(p => p.id === 'c4');
  if (kamla) kamla.creditLimit = 2000;

  const extraParties = [
    { id: 'c5', name: 'Vijay Verma', type: 'customer' as const, aliases: ['vijay'], phone: '919800000005', creditLimit: 3000 },
    { id: 'c6', name: 'Anita Joshi', type: 'customer' as const, aliases: ['anita'], creditLimit: 1800 }, // NO phone (tests hiding WhatsApp cleanly)
    { id: 'c7', name: 'Deepak Nair', type: 'customer' as const, aliases: ['deepak'], phone: '919800000007', creditLimit: 2500 },
    { id: 'c8', name: 'Neha Kulkarni', type: 'customer' as const, aliases: ['neha'], phone: '919800000008', creditLimit: 1500 }, // Truly new customer ("Naya")
    { id: 's3', name: 'Kisan Agro Foods', type: 'supplier' as const, aliases: ['kisan'], phone: '919800000103' },
  ];
  for (const ep of extraParties) {
    if (!mem.parties.some(p => p.id === ep.id)) mem.parties.push(ep);
  }

  const save = async (env: Omit<Envelope, 'confidence' | 'layer' | 'route' | 'needsConfirm' | 'confirmReasons' | 'normalized'>) => {
    await data.saveAction({
      ...env,
      confidence: 1,
      layer: 'L1',
      route: 'card',
      needsConfirm: false,
      confirmReasons: [],
      normalized: env.raw,
    });
  };

  // Helper to get item from demoMemory
  const item = (id: string) => demoMemory.items.find(i => i.id === id)!;
  const party = (id: string) => mem.parties.find(p => p.id === id)!;

  // 1. Overdue 30+ din customers (with past repayments so Khata score is real, not "Naya")
  // c1 Ramesh Patel: old unpaid lot 38 days ago + repayments → real fair/risk score + overdue 30+
  await save({ raw: 'Ramesh old udhaar', at: isoDaysAgo(nowMs, 42, 6), source: 'voice', action: { intent: 'sale', party: { id: 'c1', name: 'Ramesh Patel', type: 'customer' }, items: [{ item: { id: 'i1', name: 'Sugar' }, qty: 10, unit: 'kg', unitPrice: 45, amount: 450 }], total: 1850, splits: [{ method: 'udhaar', amount: 1850 }] } });
  await save({ raw: 'Ramesh paid 500', at: isoDaysAgo(nowMs, 26, 7), source: 'voice', action: { intent: 'payment_in', party: { id: 'c1', name: 'Ramesh Patel', type: 'customer' }, amount: 500, splits: [{ method: 'upi', amount: 500 }] } });
  await save({ raw: 'Ramesh udhaar 2', at: isoDaysAgo(nowMs, 15, 8), source: 'voice', action: { intent: 'sale', party: { id: 'c1', name: 'Ramesh Patel', type: 'customer' }, items: [{ item: { id: 'i4', name: 'Toor dal' }, qty: 10, unit: 'kg', unitPrice: 140, amount: 1400 }], total: 1750, splits: [{ method: 'udhaar', amount: 1750 }] } });
  await save({ raw: 'Ramesh paid 400', at: isoDaysAgo(nowMs, 6, 9), source: 'voice', action: { intent: 'payment_in', party: { id: 'c1', name: 'Ramesh Patel', type: 'customer' }, amount: 400, splits: [{ method: 'cash', amount: 400 }] } });

  // c5 Vijay Verma: old unpaid 35 days ago, near/over limit (score = risk, real number!)
  await save({ raw: 'Vijay old udhaar', at: isoDaysAgo(nowMs, 35, 5), source: 'voice', action: { intent: 'sale', party: { id: 'c5', name: 'Vijay Verma', type: 'customer' }, items: [{ item: { id: 'i5', name: 'Fortune oil' }, qty: 10, unit: 'l', unitPrice: 150, amount: 1500 }], total: 2450, splits: [{ method: 'udhaar', amount: 2450 }] } });
  await save({ raw: 'Vijay paid 300', at: isoDaysAgo(nowMs, 18, 6), source: 'voice', action: { intent: 'payment_in', party: { id: 'c5', name: 'Vijay Verma', type: 'customer' }, amount: 300, splits: [{ method: 'cash', amount: 300 }] } });
  await save({ raw: 'Vijay udhaar 2', at: isoDaysAgo(nowMs, 4, 7), source: 'voice', action: { intent: 'sale', party: { id: 'c5', name: 'Vijay Verma', type: 'customer' }, items: [{ item: { id: 'i2', name: 'Rice' }, qty: 10, unit: 'kg', unitPrice: 60, amount: 600 }], total: 600, splits: [{ method: 'udhaar', amount: 600 }] } });

  // c2 Suresh Shah: fast payer (~4 days) → GOOD score
  for (const d of [48, 36, 24, 12, 5]) {
    await save({ raw: 'Suresh sale', at: isoDaysAgo(nowMs, d, 5), source: 'voice', action: { intent: 'sale', party: { id: 'c2', name: 'Suresh Shah', type: 'customer' }, items: [{ item: { id: 'i1', name: 'Sugar' }, qty: 10, unit: 'kg', unitPrice: 45, amount: 450 }], total: 900, splits: [{ method: 'udhaar', amount: 900 }] } });
    if (d > 5) {
      await save({ raw: 'Suresh pay', at: isoDaysAgo(nowMs, d - 3, 7), source: 'voice', action: { intent: 'payment_in', party: { id: 'c2', name: 'Suresh Shah', type: 'customer' }, amount: 900, splits: [{ method: d % 24 === 0 ? 'upi' : 'cash', amount: 900 }] } });
    }
  }

  // c3 Meena Ben: medium payer (~8 days) → FAIR/GOOD score
  for (const d of [45, 29, 14, 3]) {
    await save({ raw: 'Meena sale', at: isoDaysAgo(nowMs, d, 6), source: 'voice', action: { intent: 'sale', party: { id: 'c3', name: 'Meena Ben', type: 'customer' }, items: [{ item: { id: 'i9', name: 'Milk' }, qty: 5, unit: 'l', unitPrice: 66, amount: 330 }], total: 650, splits: [{ method: 'udhaar', amount: 650 }] } });
    if (d > 3) {
      await save({ raw: 'Meena pay', at: isoDaysAgo(nowMs, d - 7, 8), source: 'voice', action: { intent: 'payment_in', party: { id: 'c3', name: 'Meena Ben', type: 'customer' }, amount: 550, splits: [{ method: 'upi', amount: 550 }] } });
    }
  }

  // c4 Kamla Devi: steady payer (~5 days), active due
  for (const d of [40, 22, 9]) {
    await save({ raw: 'Kamla sale', at: isoDaysAgo(nowMs, d, 5), source: 'voice', action: { intent: 'sale', party: { id: 'c4', name: 'Kamla Devi', type: 'customer' }, items: [{ item: { id: 'i3', name: 'Wheat flour' }, qty: 10, unit: 'kg', unitPrice: 40, amount: 400 }], total: 700, splits: [{ method: 'udhaar', amount: 700 }] } });
    if (d > 9) {
      await save({ raw: 'Kamla pay', at: isoDaysAgo(nowMs, d - 4, 9), source: 'voice', action: { intent: 'payment_in', party: { id: 'c4', name: 'Kamla Devi', type: 'customer' }, amount: 700, splits: [{ method: 'cash', amount: 700 }] } });
    }
  }

  // c6 Anita Joshi: NO PHONE (hides WhatsApp cleanly!), real score
  for (const d of [38, 21, 6]) {
    await save({ raw: 'Anita sale', at: isoDaysAgo(nowMs, d, 7), source: 'text', action: { intent: 'sale', party: { id: 'c6', name: 'Anita Joshi', type: 'customer' }, items: [{ item: { id: 'i6', name: 'Maggi' }, qty: 10, unit: 'pkt', unitPrice: 14, amount: 140 }], total: 540, splits: [{ method: 'udhaar', amount: 540 }] } });
    if (d > 6) {
      await save({ raw: 'Anita pay', at: isoDaysAgo(nowMs, d - 5, 10), source: 'voice', action: { intent: 'payment_in', party: { id: 'c6', name: 'Anita Joshi', type: 'customer' }, amount: 540, splits: [{ method: 'upi', amount: 540 }] } });
    }
  }

  // c7 Deepak Nair: regular payer, small due
  for (const d of [32, 16, 2]) {
    await save({ raw: 'Deepak sale', at: isoDaysAgo(nowMs, d, 8), source: 'voice', action: { intent: 'sale', party: { id: 'c7', name: 'Deepak Nair', type: 'customer' }, items: [{ item: { id: 'i10', name: 'Tea' }, qty: 1, unit: 'kg', unitPrice: 500, amount: 500 }], total: 500, splits: [{ method: 'udhaar', amount: 500 }] } });
    if (d > 2) {
      await save({ raw: 'Deepak pay', at: isoDaysAgo(nowMs, d - 6, 11), source: 'voice', action: { intent: 'payment_in', party: { id: 'c7', name: 'Deepak Nair', type: 'customer' }, amount: 500, splits: [{ method: 'card', amount: 500 }] } });
    }
  }

  // c8 Neha Kulkarni: TRULY NEW ("Naya") — 1 small recent udhaar, 0 repayments
  await save({ raw: 'Neha first udhaar', at: isoDaysAgo(nowMs, 2, 11), source: 'voice', action: { intent: 'sale', party: { id: 'c8', name: 'Neha Kulkarni', type: 'customer' }, items: [{ item: { id: 'i8', name: 'Parle-G' }, qty: 5, unit: 'pkt', unitPrice: 10, amount: 50 }], total: 240, splits: [{ method: 'udhaar', amount: 240 }] } });

  // 2. Daily cash / UPI / card sales over 60 days (so range filters + "Pichle period se compare" are rich!)
  const walkCustomers = ['c1', 'c2', 'c3', 'c4', 'c6', 'c7'];
  for (let d = 59; d >= 0; d--) {
    const dayBoost = d < 30 ? 1.15 : 0.92; // current 30d shows realistic lift vs prior 30d
    const cid = walkCustomers[Math.floor(rng() * walkCustomers.length)];
    const p = party(cid);
    const it = item(d % 3 === 0 ? 'i1' : d % 3 === 1 ? 'i5' : 'i2');
    const cashAmt = Math.round((300 + rng() * 650) * dayBoost);
    const upiAmt = Math.round((250 + rng() * 750) * dayBoost);
    const cardAmt = d % 4 === 0 ? Math.round((150 + rng() * 250) * dayBoost) : 0;
    const total = cashAmt + upiAmt + cardAmt;
    const splits = [
      { method: 'cash' as const, amount: cashAmt },
      { method: 'upi' as const, amount: upiAmt },
      ...(cardAmt > 0 ? [{ method: 'card' as const, amount: cardAmt }] : []),
    ];
    await save({
      raw: `${p.name} sale`,
      at: isoDaysAgo(nowMs, d, 12),
      source: 'voice',
      action: { intent: 'sale', party: { id: p.id, name: p.name, type: 'customer' }, items: [{ item: { id: it.id, name: it.name }, qty: 2, unit: it.unit, unitPrice: it.sellPrice ?? 50, amount: total }], total, splits },
    });
  }

  // 3. Supplier purchases + payments across 60 days (with real payable dues & bills due this week!)
  const supPlan: { sid: string; daysAgo: number; total: number; paid: number; items: { id: string; qty: number; rate: number }[] }[] = [
    { sid: 's1', daysAgo: 52, total: 9800, paid: 9800, items: [{ id: 'i1', qty: 100, rate: 41 }, { id: 'i4', qty: 40, rate: 118 }] },
    { sid: 's1', daysAgo: 38, total: 11200, paid: 11200, items: [{ id: 'i1', qty: 100, rate: 42 }, { id: 'i4', qty: 45, rate: 122 }] },
    { sid: 's1', daysAgo: 21, total: 12600, paid: 9000, items: [{ id: 'i1', qty: 100, rate: 43 }, { id: 'i4', qty: 50, rate: 126 }] },
    { sid: 's1', daysAgo: 8, total: 14500, paid: 3000, items: [{ id: 'i1', qty: 100, rate: 45 }, { id: 'i4', qty: 50, rate: 132 }] },
    { sid: 's2', daysAgo: 47, total: 7200, paid: 7200, items: [{ id: 'i5', qty: 30, rate: 136 }, { id: 'i3', qty: 80, rate: 33 }] },
    { sid: 's2', daysAgo: 28, total: 8400, paid: 8400, items: [{ id: 'i5', qty: 35, rate: 139 }, { id: 'i3', qty: 85, rate: 34 }] },
    { sid: 's2', daysAgo: 6, total: 9100, paid: 2500, items: [{ id: 'i5', qty: 35, rate: 148 }, { id: 'i3', qty: 90, rate: 35 }] },
    { sid: 's3', daysAgo: 34, total: 5400, paid: 5400, items: [{ id: 'i2', qty: 60, rate: 51 }, { id: 'i6', qty: 100, rate: 11.5 }] },
    { sid: 's3', daysAgo: 11, total: 6300, paid: 3000, items: [{ id: 'i2', qty: 70, rate: 53 }, { id: 'i6', qty: 120, rate: 12.2 }] },
  ];

  const priceHistory: AnalyticsPricePoint[] = [];
  for (const sp of supPlan) {
    const sup = party(sp.sid);
    const at = isoDaysAgo(nowMs, sp.daysAgo, 4);
    await save({
      raw: `${sup.name} bill ₹${sp.total}`,
      at,
      source: 'photo',
      action: {
        intent: 'purchase',
        party: { id: sup.id, name: sup.name, type: 'supplier' },
        items: sp.items.map(l => ({ item: { id: l.id, name: item(l.id).name }, qty: l.qty, unit: item(l.id).unit, unitPrice: l.rate, amount: Math.round(l.qty * l.rate) })),
        total: sp.total,
      },
    });
    for (const l of sp.items) {
      priceHistory.push({
        itemId: l.id,
        itemName: item(l.id).name,
        unit: item(l.id).unit,
        supplierId: sup.id,
        supplierName: sup.name,
        side: 'buy',
        price: l.rate,
        source: 'bill',
        at,
      });
    }
    if (sp.paid > 0) {
      await save({
        raw: `${sup.name} payment ₹${sp.paid}`,
        at: isoDaysAgo(nowMs, Math.max(0, sp.daysAgo - 2), 6),
        source: 'voice',
        action: { intent: 'payment_out', party: { id: sup.id, name: sup.name, type: 'supplier' }, amount: sp.paid, splits: [{ method: 'upi', amount: sp.paid }] },
      });
    }
  }

  // Reorder due items + pending orders
  const reorderDue: ReorderDueItem[] = [
    { itemId: 'i6', name: 'Maggi', reason: 'khatam', avgCycleDays: 7 },
    { itemId: 'i1', name: 'Sugar', reason: 'gap', avgCycleDays: 8 },
    { itemId: 'i9', name: 'Milk', reason: 'standing', avgCycleDays: 1 },
  ];

  const pendingOrders: InsightPendingOrder[] = [
    {
      id: 'ord-demo-1',
      supplierId: 's1',
      supplierName: 'Sharma Traders',
      status: 'sent',
      at: isoDaysAgo(nowMs, 2, 10),
      lines: [
        { itemId: 'i1', name: 'Sugar', qty: 50, unit: 'kg' },
        { itemId: 'i4', name: 'Toor dal', qty: 20, unit: 'kg' },
      ],
      whatsappUrl: 'https://wa.me/919800000101?text=' + encodeURIComponent('Sharma Traders: 50 kg Sugar, 20 kg Toor dal bhej dijiye'),
    },
    {
      id: 'ord-demo-2',
      supplierId: 's3',
      supplierName: 'Kisan Agro Foods',
      status: 'pending',
      at: isoDaysAgo(nowMs, 1, 9),
      lines: [{ itemId: 'i6', name: 'Maggi', qty: 60, unit: 'pkt' }],
      whatsappUrl: 'https://wa.me/919800000103?text=' + encodeURIComponent('Kisan Agro Foods: 60 pkt Maggi bhej dijiye'),
    },
  ];

  return { data, priceHistory, reorderDue, pendingOrders, reminders: [], extraTransactions: [] };
}
