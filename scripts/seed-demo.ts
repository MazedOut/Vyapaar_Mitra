// Separate 30-day analytics demo shop seeder (never touches the main shop 11111111-1111-4111-8111-111111111111).
// Usage:
//   npx tsx scripts/seed-demo.ts             # seed (skips if already seeded unless --reset)
//   npx tsx scripts/seed-demo.ts --reset     # delete ONLY the separate demo shop, then re-seed 30 days
//   npx tsx scripts/seed-demo.ts --clean     # delete ONLY the separate demo shop
//   npx tsx scripts/seed-demo.ts --dry-run   # generate and print summary stats without touching Supabase
import { createClient } from '@supabase/supabase-js';
import {
  computeDailySummary,
  computeKhataScore,
  computeSupplierSpend,
  computeUdhaarAgeing,
  toIstDateKey,
  type AnalyticsParty,
  type AnalyticsPricePoint,
  type AnalyticsTx,
} from '../packages/core/src/analytics';
import { loadEnv } from '../apps/api/src/services/env';

export const ANALYTICS_DEMO_SHOP_ID = '99999999-9999-4999-8999-999999999999';
export const ANALYTICS_DEMO_SHOP_NAME = 'Mitra Analytics Demo Kirana';

const DAY_MS = 86_400_000;

function makeId(prefix: string, n: number): string {
  const hex = n.toString(16).padStart(12, '0');
  return `${prefix}-${prefix.slice(0, 4)}-4${prefix.slice(1, 4)}-8${prefix.slice(1, 4)}-${hex}`;
}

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

export interface DemoDataset {
  shop: {
    id: string;
    name: string;
    owner_phone: string;
    upi_id: string;
    language: 'hinglish';
    confirm_limit: number;
    employee_limit: number;
  };
  parties: {
    id: string;
    shop_id: string;
    type: 'customer' | 'supplier';
    name: string;
    phone: string;
    aliases: string[];
    credit_limit: number | null;
    khata_token: string;
  }[];
  items: {
    id: string;
    shop_id: string;
    name: string;
    unit: 'kg' | 'l' | 'pc' | 'pkt';
    aliases: string[];
    sell_price: number;
    buy_price: number;
    last_bought_at: string;
    last_khatam_at: string | null;
  }[];
  transactions: {
    id: string;
    shop_id: string;
    kind: 'sale' | 'payment_in' | 'purchase' | 'payment_out';
    party_id: string | null;
    total: number;
    status: 'active';
    raw_text: string;
    card_text: string;
    source: 'voice' | 'photo';
    parsed_by: 'L1' | 'L3';
    created_at: string;
  }[];
  splits: {
    id: string;
    shop_id: string;
    transaction_id: string;
    method: 'cash' | 'upi' | 'card' | 'udhaar';
    amount: number;
    paid_at: string;
  }[];
  priceHistory: {
    id: string;
    shop_id: string;
    item_id: string;
    supplier_id: string | null;
    side: 'buy';
    price: number;
    unit: string;
    source: 'bill';
    at: string;
  }[];
  stockEvents: {
    id: string;
    shop_id: string;
    item_id: string;
    party_id: string | null;
    kind: 'purchase' | 'khatam';
    qty: number | null;
    unit: string;
    at: string;
    cycle_days: number | null;
  }[];
}

export function generate30DayDemoData(now = new Date()): DemoDataset {
  const rng = mulberry32(20261219);
  const shopId = ANALYTICS_DEMO_SHOP_ID;

  const customerDefs = [
    { name: 'Ramesh Patel', phone: '919900000001', limit: 2500, profile: 'fast' as const },
    { name: 'Suresh Shah', phone: '919900000002', limit: 3000, profile: 'fast' as const },
    { name: 'Meena Ben', phone: '919900000003', limit: 2000, profile: 'medium' as const },
    { name: 'Kamla Devi', phone: '919900000004', limit: 2000, profile: 'medium' as const },
    { name: 'Dinesh Parmar', phone: '919900000005', limit: 3000, profile: 'slow' as const },
    { name: 'Mahesh Verma', phone: '919900000006', limit: 1500, profile: 'overdue' as const },
    { name: 'Bhavna Modi', phone: '919900000007', limit: 2000, profile: 'fast' as const },
    { name: 'Kiran Joshi', phone: '919900000008', limit: 2000, profile: 'medium' as const },
    { name: 'Pooja Sharma', phone: '919900000009', limit: 1200, profile: 'overdue' as const },
    { name: 'Geeta Ben', phone: '919900000010', limit: 1500, profile: 'none' as const },
  ];

  const supplierDefs = [
    { name: 'Sharma Traders', phone: '919900000101' },
    { name: 'Patel Wholesale', phone: '919900000102' },
    { name: 'Mehta Distributors', phone: '919900000103' },
  ];

  const itemDefs: { name: string; unit: 'kg' | 'l' | 'pc' | 'pkt'; sell: number; buyPrices: number[]; supplierIdx: number; khatamDaysAgo?: number; aliases: string[] }[] = [
    { name: 'Sugar', unit: 'kg', sell: 46, buyPrices: [40, 41, 42, 44.5], supplierIdx: 0, aliases: ['cheeni', 'chini', 'khand'] },
    { name: 'Rice', unit: 'kg', sell: 60, buyPrices: [52, 53, 54, 54], supplierIdx: 0, aliases: ['chawal', 'rice'] },
    { name: 'Wheat flour', unit: 'kg', sell: 40, buyPrices: [34, 34.5, 35, 36.5], supplierIdx: 0, aliases: ['atta', 'lot'] },
    { name: 'Toor dal', unit: 'kg', sell: 142, buyPrices: [122, 124, 128, 132], supplierIdx: 1, aliases: ['dal', 'toor dal'] },
    { name: 'Fortune oil', unit: 'l', sell: 155, buyPrices: [132, 136, 138, 146], supplierIdx: 1, aliases: ['tel', 'oil', 'fortune'] },
    { name: 'Maggi', unit: 'pkt', sell: 14, buyPrices: [11.5, 11.8, 12, 12], supplierIdx: 2, khatamDaysAgo: 1, aliases: ['maggi', 'noodles'] },
    { name: 'Parle-G', unit: 'pkt', sell: 10, buyPrices: [8.2, 8.4, 8.5, 8.5], supplierIdx: 2, aliases: ['parle g', 'biscuit'] },
    { name: 'Milk', unit: 'l', sell: 66, buyPrices: [59, 60, 60, 61], supplierIdx: 2, khatamDaysAgo: 0, aliases: ['doodh', 'milk'] },
    { name: 'Tea', unit: 'kg', sell: 500, buyPrices: [430, 435, 440, 465], supplierIdx: 1, aliases: ['chai', 'tea'] },
    { name: 'Tata Salt', unit: 'kg', sell: 28, buyPrices: [23, 23.5, 24, 24], supplierIdx: 0, khatamDaysAgo: 2, aliases: ['namak', 'salt'] },
  ];

  const parties: DemoDataset['parties'] = [
    ...customerDefs.map((c, idx) => ({
      id: makeId('a2222222', idx + 1),
      shop_id: shopId,
      type: 'customer' as const,
      name: c.name,
      phone: c.phone,
      aliases: [c.name.split(' ')[0].toLowerCase()],
      credit_limit: c.limit,
      khata_token: `analytics-demo-c${idx + 1}`,
    })),
    ...supplierDefs.map((s, idx) => ({
      id: makeId('a3333333', idx + 1),
      shop_id: shopId,
      type: 'supplier' as const,
      name: s.name,
      phone: s.phone,
      aliases: [s.name.split(' ')[0].toLowerCase()],
      credit_limit: null,
      khata_token: `analytics-demo-s${idx + 1}`,
    })),
  ];

  const customers = parties.slice(0, customerDefs.length);
  const suppliers = parties.slice(customerDefs.length);

  const items: DemoDataset['items'] = itemDefs.map((it, idx) => ({
    id: makeId('a4444444', idx + 1),
    shop_id: shopId,
    name: it.name,
    unit: it.unit,
    aliases: it.aliases,
    sell_price: it.sell,
    buy_price: it.buyPrices[it.buyPrices.length - 1],
    last_bought_at: new Date(now.getTime() - (2 + (idx % 6)) * DAY_MS).toISOString(),
    last_khatam_at:
      it.khatamDaysAgo !== undefined
        ? new Date(now.getTime() - it.khatamDaysAgo * DAY_MS).toISOString()
        : null,
  }));

  const transactions: DemoDataset['transactions'] = [];
  const splits: DemoDataset['splits'] = [];
  const priceHistory: DemoDataset['priceHistory'] = [];
  const stockEvents: DemoDataset['stockEvents'] = [];

  let txSeq = 1;
  let splitSeq = 1;
  let phSeq = 1;
  let seSeq = 1;

  const pushTx = (
    kind: DemoDataset['transactions'][number]['kind'],
    partyId: string | null,
    total: number,
    at: Date,
    raw: string,
    txSplits: { method: 'cash' | 'upi' | 'card' | 'udhaar'; amount: number }[],
    source: 'voice' | 'photo' = 'voice',
  ) => {
    const id = makeId('a5555555', txSeq++);
    const iso = at.toISOString();
    transactions.push({
      id,
      shop_id: shopId,
      kind,
      party_id: partyId,
      total,
      status: 'active',
      raw_text: raw,
      card_text: raw,
      source,
      parsed_by: 'L1',
      created_at: iso,
    });
    for (const sp of txSplits) {
      splits.push({
        id: makeId('a6666666', splitSeq++),
        shop_id: shopId,
        transaction_id: id,
        method: sp.method,
        amount: sp.amount,
        paid_at: iso,
      });
    }
  };

  // Seed 35 days back so overdue 30+ day ageing bucket has realistic unpaid entries too.
  for (let daysAgo = 35; daysAgo >= 0; daysAgo--) {
    const dayDate = new Date(now.getTime() - daysAgo * DAY_MS);
    const hourBase = 10 + Math.floor(rng() * 6);
    dayDate.setHours(hourBase, Math.floor(rng() * 50), 0, 0);

    // 1. Daily walk-in cash + UPI + occasional card sales (every day)
    const walkInCash = 600 + Math.round(rng() * 900);
    const walkInUpi = 700 + Math.round(rng() * 1100);
    const walkInCard = daysAgo % 3 === 0 ? 200 + Math.round(rng() * 350) : 0;
    const wTotal = walkInCash + walkInUpi + walkInCard;
    pushTx(
      'sale',
      null,
      wTotal,
      dayDate,
      `Walk-in sales: cash ₹${walkInCash}, UPI ₹${walkInUpi}`,
      [
        { method: 'cash', amount: walkInCash },
        { method: 'upi', amount: walkInUpi },
        ...(walkInCard > 0 ? [{ method: 'card' as const, amount: walkInCard }] : []),
      ],
    );

    // 2. Customer udhaar & repayment scenarios keyed by profile
    for (let ci = 0; ci < customers.length; ci++) {
      const cust = customers[ci];
      const def = customerDefs[ci];
      const t = new Date(dayDate.getTime() + (ci + 1) * 180_000);

      if (def.profile === 'fast' && daysAgo % 6 === ci % 6 && daysAgo >= 2) {
        const amt = 300 + Math.round(rng() * 450);
        pushTx('sale', cust.id, amt, t, `${cust.name} udhaar ₹${amt}`, [{ method: 'udhaar', amount: amt }]);
        const repayAt = new Date(t.getTime() + (2 + (ci % 2)) * DAY_MS);
        if (repayAt.getTime() <= now.getTime()) {
          const method = ci % 2 === 0 ? 'upi' : 'cash';
          pushTx('payment_in', cust.id, amt, repayAt, `${cust.name} paid ₹${amt} ${method}`, [{ method, amount: amt }]);
        }
      }

      if (def.profile === 'medium' && daysAgo % 9 === ci % 9 && daysAgo >= 5) {
        const amt = 450 + Math.round(rng() * 400);
        pushTx('sale', cust.id, amt, t, `${cust.name} udhaar ₹${amt}`, [{ method: 'udhaar', amount: amt }]);
        const paid = Math.round(amt * 0.7);
        const repayAt = new Date(t.getTime() + 8 * DAY_MS);
        if (repayAt.getTime() <= now.getTime()) {
          pushTx('payment_in', cust.id, paid, repayAt, `${cust.name} paid ₹${paid} upi`, [{ method: 'upi', amount: paid }]);
        }
      }

      if (def.profile === 'slow' && (daysAgo === 24 || daysAgo === 12 || daysAgo === 0)) {
        const amt = 650 + ci * 40;
        pushTx('sale', cust.id, amt, t, `${cust.name} udhaar ₹${amt}`, [{ method: 'udhaar', amount: amt }]);
        if (daysAgo === 24) {
          const repayAt = new Date(t.getTime() + 18 * DAY_MS);
          pushTx('payment_in', cust.id, 300, repayAt, `${cust.name} paid ₹300 cash`, [{ method: 'cash', amount: 300 }]);
        }
      }

      if (def.profile === 'overdue' && daysAgo === 34) {
        const amt = 1100 + ci * 60;
        pushTx('sale', cust.id, amt, t, `${cust.name} purana udhaar ₹${amt}`, [{ method: 'udhaar', amount: amt }]);
      }
      if (def.profile === 'overdue' && daysAgo === 16) {
        const amt = 420;
        pushTx('sale', cust.id, amt, t, `${cust.name} udhaar ₹${amt}`, [{ method: 'udhaar', amount: amt }]);
      }
    }

    // 3. Supplier purchases & payments out (every 4–5 days + one today so daily summary shows real values)
    if (daysAgo === 0 || daysAgo % 5 === 0) {
      const supIdx = Math.floor(daysAgo / 5) % suppliers.length;
      const sup = suppliers[supIdx];
      const billAmt = 3800 + Math.round(rng() * 6200);
      const pTime = new Date(dayDate.getTime() + 2 * 3600_000);
      pushTx('purchase', sup.id, billAmt, pTime, `${sup.name} bill ₹${billAmt}`, [], 'photo');

      if (daysAgo === 0 || daysAgo % 10 === 0) {
        const payAmt = Math.min(billAmt, 2000 + Math.round(rng() * 3000));
        const method = supIdx % 2 === 0 ? 'upi' : 'cash';
        pushTx(
          'payment_out',
          sup.id,
          payAmt,
          new Date(pTime.getTime() + 1800_000),
          `${sup.name} payment ₹${payAmt} ${method}`,
          [{ method, amount: payAmt }],
        );
      }
    }
  }

  // Price history (4 points per item over 30 days) + purchase/khatam stock events (NO stock counting)
  const sampleOffsets = [28, 18, 9, 1];
  for (let ii = 0; ii < items.length; ii++) {
    const it = items[ii];
    const def = itemDefs[ii];
    const sup = suppliers[def.supplierIdx];

    for (let pi = 0; pi < def.buyPrices.length; pi++) {
      const at = new Date(now.getTime() - sampleOffsets[pi] * DAY_MS).toISOString();
      priceHistory.push({
        id: makeId('a7777777', phSeq++),
        shop_id: shopId,
        item_id: it.id,
        supplier_id: sup.id,
        side: 'buy',
        price: def.buyPrices[pi],
        unit: it.unit,
        source: 'bill',
        at,
      });
      stockEvents.push({
        id: makeId('a8888888', seSeq++),
        shop_id: shopId,
        item_id: it.id,
        party_id: sup.id,
        kind: 'purchase',
        qty: 10 + (pi * 2),
        unit: it.unit,
        at,
        cycle_days: pi > 0 ? sampleOffsets[pi - 1] - sampleOffsets[pi] : null,
      });
    }

    if (def.khatamDaysAgo !== undefined) {
      stockEvents.push({
        id: makeId('a8888888', seSeq++),
        shop_id: shopId,
        item_id: it.id,
        party_id: null,
        kind: 'khatam',
        qty: null,
        unit: it.unit,
        at: new Date(now.getTime() - def.khatamDaysAgo * DAY_MS).toISOString(),
        cycle_days: 9,
      });
    }
  }

  return {
    shop: {
      id: shopId,
      name: ANALYTICS_DEMO_SHOP_NAME,
      owner_phone: '919900000000',
      upi_id: 'mitraanalytics@upi',
      language: 'hinglish',
      confirm_limit: 5000,
      employee_limit: 1000,
    },
    parties,
    items,
    transactions,
    splits,
    priceHistory,
    stockEvents,
  };
}

function summarizeDataset(ds: DemoDataset, now: Date) {
  const analyticsParties: AnalyticsParty[] = ds.parties.map(p => ({
    id: p.id,
    name: p.name,
    type: p.type,
    phone: p.phone,
    creditLimit: p.credit_limit ?? undefined,
  }));
  const splitsByTx = new Map<string, { method: 'cash' | 'upi' | 'card' | 'udhaar'; amount: number; paidAt: string }[]>();
  for (const sp of ds.splits) {
    const arr = splitsByTx.get(sp.transaction_id) ?? [];
    arr.push({ method: sp.method, amount: sp.amount, paidAt: sp.paid_at });
    splitsByTx.set(sp.transaction_id, arr);
  }
  const analyticsTxs: AnalyticsTx[] = ds.transactions.map(t => ({
    id: t.id,
    kind: t.kind,
    partyId: t.party_id ?? undefined,
    total: t.total,
    status: t.status,
    createdAt: t.created_at,
    splits: splitsByTx.get(t.id) ?? [],
  }));
  const itemById = new Map(ds.items.map(i => [i.id, i]));
  const partyById = new Map(ds.parties.map(p => [p.id, p]));
  const analyticsPrices: AnalyticsPricePoint[] = ds.priceHistory.map(ph => {
    const it = itemById.get(ph.item_id)!;
    return {
      itemId: ph.item_id,
      itemName: it.name,
      unit: ph.unit,
      supplierId: ph.supplier_id ?? undefined,
      supplierName: ph.supplier_id ? partyById.get(ph.supplier_id)?.name : undefined,
      side: ph.side,
      price: ph.price,
      source: ph.source,
      at: ph.at,
    };
  });
  const reorderDue = ds.items
    .filter(i => i.last_khatam_at && i.last_khatam_at >= i.last_bought_at)
    .map(i => ({ itemId: i.id, name: i.name, reason: 'khatam' }));

  const daily = computeDailySummary({
    dateIst: toIstDateKey(now),
    transactions: analyticsTxs,
    reorderDue,
    priceHistory: analyticsPrices,
  });
  const ageing = computeUdhaarAgeing(analyticsParties, analyticsTxs, now);
  const suppliers = computeSupplierSpend(analyticsParties, analyticsTxs);
  const scores = analyticsParties
    .filter(p => p.type === 'customer')
    .map(p => computeKhataScore(p, analyticsTxs, now));

  return { daily, ageing, suppliers, scores };
}

async function runCli() {
  loadEnv();
  const args = new Set(process.argv.slice(2));
  const isDryRun = args.has('--dry-run');
  const isReset = args.has('--reset');
  const isClean = args.has('--clean');

  const now = new Date();
  const ds = generate30DayDemoData(now);

  if (isDryRun) {
    const stats = summarizeDataset(ds, now);
    console.log(`[seed-demo] DRY RUN for separate shop ${ds.shop.name} (${ds.shop.id})`);
    console.log(
      `Rows: ${ds.parties.length} parties, ${ds.items.length} items, ${ds.transactions.length} transactions, ${ds.splits.length} splits, ${ds.priceHistory.length} price_history, ${ds.stockEvents.length} stock_events`,
    );
    console.log('Today summary:', JSON.stringify(stats.daily));
    console.log('Udhaar ageing:', JSON.stringify(stats.ageing.buckets));
    console.log(
      'Khata scores (beta):',
      stats.scores.map(s => `${s.name}: ${s.score ?? 'N/A'} (${s.band})`).join(', '),
    );
    return;
  }

  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !key) {
    console.error('[seed-demo] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env (use --dry-run to preview offline).');
    process.exit(1);
  }

  const db = createClient(url, key);

  if (isClean || isReset) {
    const { error } = await db.from('shops').delete().eq('id', ANALYTICS_DEMO_SHOP_ID);
    if (error) {
      console.error(`[seed-demo] Reset failed (check service key / delete permissions): ${error.message}`);
      process.exit(1);
    }
    console.log(`[seed-demo] Cleaned separate demo shop ${ANALYTICS_DEMO_SHOP_ID}`);
    if (isClean) return;
  }

  // Upsert shop & seed rows
  const { error: shopErr } = await db.from('shops').upsert(ds.shop, { onConflict: 'id' });
  if (shopErr) throw new Error(`shops: ${shopErr.message}`);

  const { error: pErr } = await db.from('parties').upsert(ds.parties, { onConflict: 'id' });
  if (pErr) throw new Error(`parties: ${pErr.message}`);

  const { error: iErr } = await db.from('items').upsert(ds.items, { onConflict: 'id' });
  if (iErr) throw new Error(`items: ${iErr.message}`);

  const { error: tErr } = await db.from('transactions').upsert(ds.transactions, { onConflict: 'id' });
  if (tErr) throw new Error(`transactions: ${tErr.message}`);

  const { error: sErr } = await db.from('payment_splits').upsert(ds.splits, { onConflict: 'id' });
  if (sErr) throw new Error(`payment_splits: ${sErr.message}`);

  const { error: phErr } = await db.from('price_history').upsert(ds.priceHistory, { onConflict: 'id' });
  if (phErr) throw new Error(`price_history: ${phErr.message}`);

  const { error: seErr } = await db.from('stock_events').upsert(ds.stockEvents, { onConflict: 'id' });
  if (seErr) throw new Error(`stock_events: ${seErr.message}`);

  console.log(
    `[seed-demo] Seeded ${ds.shop.name} (${ds.shop.id}): ${ds.transactions.length} transactions, ${ds.splits.length} splits, ${ds.priceHistory.length} price_history, ${ds.stockEvents.length} stock_events.`,
  );
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/seed-demo.ts');
if (isMain) {
  runCli().catch(err => {
    console.error('[seed-demo] ERROR:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
