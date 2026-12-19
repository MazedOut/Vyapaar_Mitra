import type { CustomerSummary, HistoryEntry, LedgerPage } from '@vyapaar/core';
import { authStore } from './auth-store';
import { DEMO_SHOP_ID, getShopState } from './store';

const month = (ms: number) => new Date(ms + 19800000).toISOString().slice(0, 7);
export function spending(rows: HistoryEntry[], now = Date.now()): CustomerSummary['spending'] {
  const base = new Date(month(now) + '-01T00:00:00Z');
  const months = Array.from({length: 6}, (_, i) => ({
    month: month(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - 5 + i, 1)), purchases: 0, payments: 0,
  }));
  const split = { cash: 0, card: 0, upi: 0, udhaar: 0 };
  let count = 0, total = 0, biggestPurchase = 0;
  for (const row of rows) {
    if (row.status !== 'active') continue;
    const bucket = months.find(b => b.month === month(Date.parse(row.at)));
    if (!bucket) continue;
    if (row.kind === 'payment_in') bucket.payments += row.total;
    if (row.kind !== 'sale') continue;
    count++;
    total += row.total;
    bucket.purchases += row.total;
    biggestPurchase = Math.max(biggestPurchase, row.total);
    for (const s of row.splits) split[s.method] += s.amount;
  }
  const previous = months[4].purchases;
  return { months, split, averageBasket: count ? Math.round(100 * total / count) / 100 : 0, biggestPurchase,
    vsPreviousMonth: previous ? Math.round((months[5].purchases / previous - 1) * 100) : null };
}
export async function history(id: string) {
  const data = await authStore();
  if (!data.customerHistory) throw new Error('Ledger unavailable');
  return data.customerHistory(id);
}
export function page(rows: HistoryEntry[], limit: number, before: string | undefined, audit: boolean, beforeId?: string): LedgerPage {
  const index = beforeId && before ? rows.findIndex(r => r.at === before && r.id === beforeId) : -1;
  const filtered = index >= 0 ? rows.slice(index + 1) : rows.filter(r => !before || Date.parse(r.at) < Date.parse(before));
  const entries = filtered.slice(0, limit).map(({ id, at, kind, total, splits, text, status, source, parsed_by, rawText }) => {
    const base = { id, at, kind, total, splits, status };
    // Customer text excludes raw dictation, which can mention other people.
    if (!audit) return { ...base, text: '' };
    const meta = getShopState(DEMO_SHOP_ID).auditLog.find(a => a.txId === id);
    return { ...base, text, source, parsed_by, rawText: rawText ?? meta?.envelope.raw };
  });
  const last = filtered.length > entries.length ? entries.at(-1) : undefined;
  return { entries, before: last?.at, beforeId: last?.id };
}
