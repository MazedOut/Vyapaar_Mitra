// OWNER: Yash (packages/core). Pure analytics, daily summary maths, FIFO udhaar ageing, and Khata score (beta).
// Zero network, zero database dependencies, zero hardcoded numbers. No stock counting (purchases = goods received only).
import type { PayMethod } from './schema';

export interface AnalyticsParty {
  id: string;
  name: string;
  type: 'customer' | 'supplier';
  phone?: string;
  creditLimit?: number;
}

export interface AnalyticsSplit {
  method: PayMethod;
  amount: number;
  paidAt?: string;
}

export interface AnalyticsTx {
  id: string;
  kind: 'sale' | 'payment_in' | 'purchase' | 'payment_out';
  partyId?: string;
  total: number;
  status: 'active' | 'undone';
  createdAt: string; // ISO
  splits: AnalyticsSplit[];
}

export interface AnalyticsPricePoint {
  itemId: string;
  itemName: string;
  unit: string;
  supplierId?: string;
  supplierName?: string;
  side: 'buy' | 'sell';
  price: number;
  source: string;
  at: string; // ISO
}

export interface ReorderDueItem {
  itemId?: string;
  name: string;
  reason?: string;
  avgCycleDays?: number | null;
}

export interface BuyPriceRise {
  itemId: string;
  itemName: string;
  unit: string;
  previousPrice: number;
  newPrice: number;
  changePct: number;
  supplierName?: string;
  at: string;
}

export interface DetailedDailySummary {
  date: string;
  entries: number;
  cash: number;
  upi: number;
  card: number;
  total: number;
  udhaarGiven: number;
  udhaarCollected: number;
  /** Alias kept for backward compatibility with DaySummary. */
  udhaarBack: number;
  supplierPayments: number;
  supplierPaymentsByMethod: { cash: number; upi: number; card: number };
  purchasesTotal: number;
  reorderDue: ReorderDueItem[];
  buyPriceRises: BuyPriceRise[];
}

export interface AgeingBucket {
  key: '0-7' | '8-30' | '30+';
  label: string;
  amount: number;
  count: number;
}

export interface UdhaarAgeingResult {
  buckets: AgeingBucket[];
  totalDue: number;
  byParty: { partyId: string; name: string; b0_7: number; b8_30: number; b30Plus: number; total: number }[];
}

export interface CollectionTrendPoint {
  date: string; // YYYY-MM-DD (IST)
  label: string; // DD/MM
  cash: number;
  upi: number;
  card: number;
  total: number;
  udhaarGiven: number;
  udhaarCollected: number;
}

export interface SupplierSpendRow {
  supplierId: string;
  supplierName: string;
  totalSpend: number;
  paid: number;
  due: number;
  billCount: number;
}

export interface ItemPriceHistorySeries {
  itemId: string;
  itemName: string;
  unit: string;
  latestPrice: number;
  previousPrice?: number;
  changePct?: number;
  points: { at: string; date: string; price: number; supplierName?: string; source: string }[];
}

export interface KhataScoreResult {
  partyId: string;
  name: string;
  /** 0..100 score from repayment speed & history; null when there is no udhaar ('none') or too little history ('new'). */
  score: number | null;
  /** 'new': too little history to judge (see KHATA_MIN_REPAYMENTS); never 'risk' just for being new. */
  band: 'good' | 'fair' | 'risk' | 'new' | 'none';
  avgRepayDays: number | null;
  repaidRatio: number; // 0..1
  oldestUnpaidDays: number | null;
  totalUdhaarGiven: number;
  totalRepaid: number;
  currentDue: number;
  repaymentCount: number;
  beta: true;
}

const DAY_MS = 86_400_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** YYYY-MM-DD date string in Asia/Kolkata timezone. */
export function toIstDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function udhaarSplitAmount(tx: AnalyticsTx): number {
  return round2(tx.splits.filter(s => s.method === 'udhaar').reduce((acc, s) => acc + s.amount, 0));
}

function splitSum(tx: AnalyticsTx, method: PayMethod): number {
  return round2(tx.splits.filter(s => s.method === method).reduce((acc, s) => acc + s.amount, 0));
}

/** Computes the rich daily summary from active transactions, reorder items, and buy price history. */
export function computeDailySummary(input: {
  dateIst: string;
  transactions: AnalyticsTx[];
  reorderDue?: ReorderDueItem[];
  priceHistory?: AnalyticsPricePoint[];
}): DetailedDailySummary {
  const active = input.transactions.filter(tx => tx.status === 'active' && toIstDateKey(tx.createdAt) === input.dateIst);

  let cash = 0;
  let upi = 0;
  let card = 0;
  let udhaarGiven = 0;
  let udhaarCollected = 0;
  let supplierPayments = 0;
  let supplierCash = 0;
  let supplierUpi = 0;
  let supplierCard = 0;
  let purchasesTotal = 0;

  for (const tx of active) {
    if (tx.kind === 'sale' || tx.kind === 'payment_in') {
      if (tx.splits.length > 0) {
        cash += splitSum(tx, 'cash');
        upi += splitSum(tx, 'upi');
        card += splitSum(tx, 'card');
      } else if (tx.kind === 'payment_in') {
        // If a payment_in had no explicit split rows, treat as cash received.
        cash += tx.total;
      }
    }
    if (tx.kind === 'sale') {
      udhaarGiven += udhaarSplitAmount(tx);
    } else if (tx.kind === 'payment_in') {
      udhaarCollected += tx.total;
    } else if (tx.kind === 'payment_out') {
      supplierPayments += tx.total;
      if (tx.splits.length > 0) {
        supplierCash += splitSum(tx, 'cash');
        supplierUpi += splitSum(tx, 'upi');
        supplierCard += splitSum(tx, 'card');
      } else {
        supplierCash += tx.total;
      }
    } else if (tx.kind === 'purchase') {
      purchasesTotal += tx.total;
    }
  }

  cash = round2(cash);
  upi = round2(upi);
  card = round2(card);
  const total = round2(cash + upi + card);

  const buyPriceRises = computeBuyPriceRises(input.priceHistory ?? []);

  return {
    date: input.dateIst,
    entries: active.length,
    cash,
    upi,
    card,
    total,
    udhaarGiven: round2(udhaarGiven),
    udhaarCollected: round2(udhaarCollected),
    udhaarBack: round2(udhaarCollected),
    supplierPayments: round2(supplierPayments),
    supplierPaymentsByMethod: {
      cash: round2(supplierCash),
      upi: round2(supplierUpi),
      card: round2(supplierCard),
    },
    purchasesTotal: round2(purchasesTotal),
    reorderDue: input.reorderDue ?? [],
    buyPriceRises,
  };
}

/** Finds items whose most recent buy price is higher than the immediately previous buy price. */
export function computeBuyPriceRises(priceHistory: AnalyticsPricePoint[]): BuyPriceRise[] {
  const byItem = new Map<string, AnalyticsPricePoint[]>();
  for (const row of priceHistory) {
    if (row.side !== 'buy' || !(row.price > 0)) continue;
    const list = byItem.get(row.itemId) ?? [];
    list.push(row);
    byItem.set(row.itemId, list);
  }

  const rises: BuyPriceRise[] = [];
  for (const [itemId, list] of byItem.entries()) {
    if (list.length < 2) continue;
    list.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    const latest = list[list.length - 1];
    const prev = list[list.length - 2];
    if (latest.price > prev.price && prev.price > 0) {
      const changePct = Math.round(((latest.price - prev.price) / prev.price) * 1000) / 10;
      rises.push({
        itemId,
        itemName: latest.itemName,
        unit: latest.unit,
        previousPrice: round2(prev.price),
        newPrice: round2(latest.price),
        changePct,
        supplierName: latest.supplierName,
        at: latest.at,
      });
    }
  }

  return rises.sort((a, b) => b.changePct - a.changePct);
}

interface DebtLot {
  atMs: number;
  original: number;
  remaining: number;
}

interface RepaySample {
  amount: number;
  days: number;
}

function runCustomerFifo(partyId: string, transactions: AnalyticsTx[], nowMs: number) {
  const events = transactions
    .filter(tx => tx.status === 'active' && tx.partyId === partyId && (tx.kind === 'sale' || tx.kind === 'payment_in'))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const lots: DebtLot[] = [];
  const repaidSamples: RepaySample[] = [];
  let totalUdhaarGiven = 0;
  let totalRepaid = 0;
  let repaymentCount = 0;

  for (const tx of events) {
    const tMs = new Date(tx.createdAt).getTime();
    if (tx.kind === 'sale') {
      const u = udhaarSplitAmount(tx);
      if (u > 0) {
        lots.push({ atMs: tMs, original: u, remaining: u });
        totalUdhaarGiven += u;
      }
    } else if (tx.kind === 'payment_in' && tx.total > 0) {
      repaymentCount++;
      let payLeft = tx.total;
      totalRepaid += tx.total;
      for (const lot of lots) {
        if (payLeft <= 0) break;
        if (lot.remaining <= 0) continue;
        const applied = Math.min(lot.remaining, payLeft);
        lot.remaining = round2(lot.remaining - applied);
        payLeft = round2(payLeft - applied);
        const days = Math.max(0, (tMs - lot.atMs) / DAY_MS);
        repaidSamples.push({ amount: applied, days });
      }
    }
  }

  const openLots = lots
    .filter(l => l.remaining > 0.01)
    .map(l => ({ ...l, ageDays: Math.max(0, Math.floor((nowMs - l.atMs) / DAY_MS)) }));

  const currentDue = round2(openLots.reduce((s, l) => s + l.remaining, 0));
  const oldestUnpaidDays = openLots.length ? Math.max(...openLots.map(l => l.ageDays)) : null;

  return {
    openLots,
    repaidSamples,
    totalUdhaarGiven: round2(totalUdhaarGiven),
    totalRepaid: round2(totalRepaid),
    currentDue,
    oldestUnpaidDays,
    repaymentCount,
  };
}

/** FIFO udhaar ageing into 0-7, 8-30, and 30+ day buckets. */
export function computeUdhaarAgeing(
  parties: AnalyticsParty[],
  transactions: AnalyticsTx[],
  now: Date | string = new Date(),
): UdhaarAgeingResult {
  const nowMs = typeof now === 'string' ? new Date(now).getTime() : now.getTime();
  const customers = parties.filter(p => p.type === 'customer');

  let b0_7Amt = 0;
  let b8_30Amt = 0;
  let b30Amt = 0;
  let c0_7 = 0;
  let c8_30 = 0;
  let c30 = 0;

  const byParty: UdhaarAgeingResult['byParty'] = [];

  for (const cust of customers) {
    const fifo = runCustomerFifo(cust.id, transactions, nowMs);
    let p0 = 0;
    let p8 = 0;
    let p30 = 0;
    for (const lot of fifo.openLots) {
      if (lot.ageDays <= 7) {
        p0 += lot.remaining;
        c0_7++;
      } else if (lot.ageDays <= 30) {
        p8 += lot.remaining;
        c8_30++;
      } else {
        p30 += lot.remaining;
        c30++;
      }
    }
    p0 = round2(p0);
    p8 = round2(p8);
    p30 = round2(p30);
    b0_7Amt += p0;
    b8_30Amt += p8;
    b30Amt += p30;
    const total = round2(p0 + p8 + p30);
    if (total > 0) {
      byParty.push({ partyId: cust.id, name: cust.name, b0_7: p0, b8_30: p8, b30Plus: p30, total });
    }
  }

  byParty.sort((a, b) => b.total - a.total);
  const buckets: AgeingBucket[] = [
    { key: '0-7', label: '0-7 days', amount: round2(b0_7Amt), count: c0_7 },
    { key: '8-30', label: '8-30 days', amount: round2(b8_30Amt), count: c8_30 },
    { key: '30+', label: '30+ days', amount: round2(b30Amt), count: c30 },
  ];

  return {
    buckets,
    totalDue: round2(b0_7Amt + b8_30Amt + b30Amt),
    byParty,
  };
}

/** 30-day daily collection trend (cash, UPI, card, total, udhaarGiven, udhaarCollected) in IST. */
export function computeCollectionTrend(
  transactions: AnalyticsTx[],
  days = 30,
  now: Date | string = new Date(),
): CollectionTrendPoint[] {
  const nowDate = typeof now === 'string' ? new Date(now) : now;
  const count = Math.max(1, Math.min(90, days));
  const pointsMap = new Map<string, CollectionTrendPoint>();
  const orderedKeys: string[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(nowDate.getTime() - i * DAY_MS);
    const key = toIstDateKey(d);
    if (!pointsMap.has(key)) {
      orderedKeys.push(key);
      pointsMap.set(key, {
        date: key,
        label: formatShortDate(key),
        cash: 0,
        upi: 0,
        card: 0,
        total: 0,
        udhaarGiven: 0,
        udhaarCollected: 0,
      });
    }
  }

  for (const tx of transactions) {
    if (tx.status !== 'active') continue;
    const key = toIstDateKey(tx.createdAt);
    const pt = pointsMap.get(key);
    if (!pt) continue;

    if (tx.kind === 'sale' || tx.kind === 'payment_in') {
      if (tx.splits.length > 0) {
        pt.cash += splitSum(tx, 'cash');
        pt.upi += splitSum(tx, 'upi');
        pt.card += splitSum(tx, 'card');
      } else if (tx.kind === 'payment_in') {
        pt.cash += tx.total;
      }
    }
    if (tx.kind === 'sale') pt.udhaarGiven += udhaarSplitAmount(tx);
    if (tx.kind === 'payment_in') pt.udhaarCollected += tx.total;
  }

  return orderedKeys.map(k => {
    const pt = pointsMap.get(k)!;
    const cash = round2(pt.cash);
    const upi = round2(pt.upi);
    const card = round2(pt.card);
    return {
      ...pt,
      cash,
      upi,
      card,
      total: round2(cash + upi + card),
      udhaarGiven: round2(pt.udhaarGiven),
      udhaarCollected: round2(pt.udhaarCollected),
    };
  });
}

/** Spend (purchases received), payments out, and due balance per supplier. */
export function computeSupplierSpend(parties: AnalyticsParty[], transactions: AnalyticsTx[]): SupplierSpendRow[] {
  const suppliers = parties.filter(p => p.type === 'supplier');
  const rows = suppliers.map<SupplierSpendRow>(s => {
    let totalSpend = 0;
    let paid = 0;
    let billCount = 0;
    for (const tx of transactions) {
      if (tx.status !== 'active' || tx.partyId !== s.id) continue;
      if (tx.kind === 'purchase') {
        totalSpend += tx.total;
        billCount++;
      } else if (tx.kind === 'payment_out') {
        paid += tx.total;
      }
    }
    return {
      supplierId: s.id,
      supplierName: s.name,
      totalSpend: round2(totalSpend),
      paid: round2(paid),
      due: round2(Math.max(0, totalSpend - paid)),
      billCount,
    };
  });

  return rows.sort((a, b) => b.totalSpend - a.totalSpend || b.due - a.due);
}

/** Buy-price history grouped by item for charting supplier rate changes over time. */
export function computeBuyPriceHistory(priceHistory: AnalyticsPricePoint[]): ItemPriceHistorySeries[] {
  const byItem = new Map<string, AnalyticsPricePoint[]>();
  for (const row of priceHistory) {
    if (row.side !== 'buy' || !(row.price > 0)) continue;
    const list = byItem.get(row.itemId) ?? [];
    list.push(row);
    byItem.set(row.itemId, list);
  }

  const series: ItemPriceHistorySeries[] = [];
  for (const [itemId, list] of byItem.entries()) {
    list.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    const latest = list[list.length - 1];
    const prev = list.length >= 2 ? list[list.length - 2] : undefined;
    const changePct = prev && prev.price > 0 ? Math.round(((latest.price - prev.price) / prev.price) * 1000) / 10 : undefined;
    series.push({
      itemId,
      itemName: latest.itemName,
      unit: latest.unit,
      latestPrice: round2(latest.price),
      previousPrice: prev ? round2(prev.price) : undefined,
      changePct,
      points: list.map(p => ({
        at: p.at,
        date: formatShortDate(toIstDateKey(p.at)),
        price: round2(p.price),
        supplierName: p.supplierName,
        source: p.source,
      })),
    });
  }

  return series.sort((a, b) => b.points.length - a.points.length || a.itemName.localeCompare(b.itemName));
}

/** A score needs this many repayments seen... */
export const KHATA_MIN_REPAYMENTS = 2;
/** ...unless some udhaar is older than this many days and still unpaid (that is evidence, not a lack of history). */
export const KHATA_OVERDUE_DAYS = 30;

/**
 * Computes a customer's Khata score (0–100, beta) strictly from repayment speed & udhaar history:
 * - Repayment speed (0–45 pts): weighted average days to settle FIFO udhaar lots
 * - History & ratio (0–35 pts): fraction of udhaar repaid + small consistency bonus
 * - Overdue health (0–20 pts): penalty based on oldest unpaid lot age & credit limit breach
 */
export function computeKhataScore(
  party: AnalyticsParty,
  transactions: AnalyticsTx[],
  now: Date | string = new Date(),
): KhataScoreResult {
  const nowMs = typeof now === 'string' ? new Date(now).getTime() : now.getTime();
  const fifo = runCustomerFifo(party.id, transactions, nowMs);

  if (fifo.totalUdhaarGiven <= 0) {
    return {
      partyId: party.id,
      name: party.name,
      score: null,
      band: 'none',
      avgRepayDays: null,
      repaidRatio: 0,
      oldestUnpaidDays: null,
      totalUdhaarGiven: 0,
      totalRepaid: round2(fifo.totalRepaid),
      currentDue: 0,
      repaymentCount: fifo.repaymentCount,
      beta: true,
    };
  }

  // Little history: fewer than 2 repayments seen and nothing overdue past 30 days -> 'new', no number.
  // (One udhaar from last week with no repayment yet used to score ~36 = 'risk'.)
  const overdue = fifo.oldestUnpaidDays !== null && fifo.oldestUnpaidDays > KHATA_OVERDUE_DAYS;
  const littleHistory = fifo.repaymentCount < KHATA_MIN_REPAYMENTS && !overdue;

  // Weighted average repayment speed across settled FIFO lots.
  const settledTotal = fifo.repaidSamples.reduce((s, x) => s + x.amount, 0);
  const avgRepayDays =
    settledTotal > 0
      ? Math.round((fifo.repaidSamples.reduce((s, x) => s + x.days * x.amount, 0) / settledTotal) * 10) / 10
      : null;

  // 1. Repayment speed component (0–45 pts)
  let speedScore = 10; // default when nothing has been repaid yet
  if (avgRepayDays !== null) {
    if (avgRepayDays <= 3) speedScore = 45;
    else if (avgRepayDays <= 7) speedScore = 45 - ((avgRepayDays - 3) / 4) * 7; // 45..38
    else if (avgRepayDays <= 14) speedScore = 38 - ((avgRepayDays - 7) / 7) * 10; // 38..28
    else if (avgRepayDays <= 30) speedScore = 28 - ((avgRepayDays - 14) / 16) * 14; // 28..14
    else if (avgRepayDays <= 45) speedScore = 14 - ((avgRepayDays - 30) / 15) * 9; // 14..5
    else speedScore = 4;
  } else if (fifo.oldestUnpaidDays !== null && fifo.oldestUnpaidDays <= 7) {
    speedScore = 30; // recent udhaar, still within 7-day grace window
  } else if (fifo.oldestUnpaidDays !== null && fifo.oldestUnpaidDays <= 14) {
    speedScore = 22;
  }

  // 2. History / repayment ratio component (0–35 pts)
  const repaidRatio = Math.min(1, Math.max(0, fifo.totalRepaid / fifo.totalUdhaarGiven));
  const consistencyBonus = Math.min(5, fifo.repaymentCount * 1.5);
  const historyScore = Math.min(35, repaidRatio * 30 + (repaidRatio > 0 ? consistencyBonus : 0));

  // 3. Overdue & credit limit health (0–20 pts)
  let overdueScore = 20;
  if (fifo.oldestUnpaidDays !== null) {
    if (fifo.oldestUnpaidDays > 30) overdueScore = 0;
    else if (fifo.oldestUnpaidDays > 14) overdueScore = 7;
    else if (fifo.oldestUnpaidDays > 7) overdueScore = 14;
    else overdueScore = 18;
  }
  if (party.creditLimit && party.creditLimit > 0 && fifo.currentDue > party.creditLimit) {
    overdueScore = Math.max(0, overdueScore - 5);
  }

  const raw = Math.max(0, Math.min(100, Math.round(speedScore + historyScore + overdueScore)));
  const score = littleHistory ? null : raw;
  const band: KhataScoreResult['band'] = littleHistory ? 'new' : raw >= 75 ? 'good' : raw >= 50 ? 'fair' : 'risk';

  return {
    partyId: party.id,
    name: party.name,
    score,
    band,
    avgRepayDays,
    repaidRatio: Math.round(repaidRatio * 1000) / 1000,
    oldestUnpaidDays: fifo.oldestUnpaidDays,
    totalUdhaarGiven: fifo.totalUdhaarGiven,
    totalRepaid: fifo.totalRepaid,
    currentDue: fifo.currentDue,
    repaymentCount: fifo.repaymentCount,
    beta: true,
  };
}

/** Formats the daily closing summary for speechSynthesis (hi-IN) and WhatsApp sharing. */
export function formatDailySummaryText(summary: DetailedDailySummary, shopName = 'Vyapaar Mitra'): string {
  const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  const lines = [
    `${shopName} — Aaj ka hisaab (${summary.date})`,
    `Total jama: ${inr(summary.total)} (Cash ${inr(summary.cash)}, UPI ${inr(summary.upi)}${summary.card > 0 ? `, Card ${inr(summary.card)}` : ''})`,
    `Udhaar diya: ${inr(summary.udhaarGiven)} | Udhaar wapas: ${inr(summary.udhaarCollected)}`,
    `Supplier payment: ${inr(summary.supplierPayments)} | Maal aaya: ${inr(summary.purchasesTotal)}`,
  ];
  if (summary.reorderDue.length) {
    lines.push(`Reorder due: ${summary.reorderDue.map(r => r.name).join(', ')}`);
  }
  if (summary.buyPriceRises.length) {
    lines.push(
      `Buy price badha: ${summary.buyPriceRises.map(r => `${r.itemName} ${inr(r.previousPrice)}→${inr(r.newPrice)} (+${r.changePct}%)`).join(', ')}`,
    );
  }
  return lines.join('\n');
}
