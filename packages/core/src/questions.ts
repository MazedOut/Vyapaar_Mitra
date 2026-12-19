// OWNER: Yash (packages/core). Others: read-only.
// v1.3 Q&A: data questions are answered from the shop's own data with NO AI call. Pure text builders:
// apps/api loads the numbers (DataPort) and passes them in. Advice questions go to Gemini ("Salah") elsewhere.
import type { DataQuestion, ItemRef } from './schema';
import type { PartyBalance, DaySummary } from './ports';
import type { ShopItem } from './memory';
import type { PurchaseRecord } from './reorder';
import { supplierPrices, spokenName } from './reorder';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;
const periodWord = { today: 'Aaj', week: 'Is hafte', month: 'Is mahine' } as const;

/** Start of the period in IST (today 00:00, the last 7 days, or the month so far), as an ISO time. */
export function periodStart(period: 'today' | 'week' | 'month', now: Date | string = new Date()): string {
  const ist = new Date(new Date(now).getTime() + IST_MS);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  const start = period === 'today' ? day : period === 'week' ? day - 6 * DAY_MS : Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1);
  return new Date(start - IST_MS).toISOString();
}

const ageDays = (iso: string | undefined, now: Date | string) => (iso ? Math.max(0, Math.floor((new Date(now).getTime() - new Date(iso).getTime()) / DAY_MS)) : undefined);

/** Customers who owe money, oldest due first (the dues list for "Reminder bhejo"). */
export function duesByAge(balances: PartyBalance[]): PartyBalance[] {
  return balances.filter(b => b.type === 'customer' && b.balance > 0)
    .sort((a, b) => (a.oldestDue ?? '9999').localeCompare(b.oldestDue ?? '9999') || b.balance - a.balance);
}

/** Top names with amounts: "Ramesh Patel ₹1,240, Suresh Shah ₹650". */
const topList = (list: PartyBalance[], n = 3) => [...list].sort((a, b) => b.balance - a.balance).slice(0, n).map(b => `${b.name} ${inr(b.balance)}`).join(', ');

/** "kitna udhaar baaki?", "kitne logon ka udhaar baaki hai?": count, total and the biggest three. */
export function answerDuesTotal(balances: PartyBalance[]): string {
  const cust = balances.filter(b => b.type === 'customer' && b.balance > 0);
  const owe = balances.filter(b => b.type === 'supplier' && b.balance > 0);
  const total = cust.reduce((s, b) => s + b.balance, 0);
  const payable = owe.reduce((s, b) => s + b.balance, 0);
  const head = cust.length
    ? `${cust.length} ${cust.length === 1 ? 'customer' : 'logon'} ka udhaar baaki hai, total ${inr(total)}. Sabse zyada: ${topList(cust)}.`
    : 'Kisi customer ka udhaar baaki nahi hai.';
  return head + (payable > 0 ? ` Aapko suppliers ko ${inr(payable)} dena hai.` : '');
}

/** "kitne suppliers ko dena hai?": what the shop owes its suppliers. */
export function answerPayablesTotal(balances: PartyBalance[]): string {
  const owe = balances.filter(b => b.type === 'supplier' && b.balance > 0);
  if (!owe.length) return 'Kisi supplier ka paisa baaki nahi hai.';
  const total = owe.reduce((s, b) => s + b.balance, 0);
  return `${owe.length} supplier${owe.length === 1 ? '' : 's'} ko dena hai, total ${inr(total)}. Sabse zyada: ${topList(owe)}.`;
}

/** "sabse zyada udhaar kiska?" */
export function answerTopDebtor(balances: PartyBalance[], now: Date | string = new Date()): string {
  const top = balances.filter(b => b.type === 'customer' && b.balance > 0).sort((a, b) => b.balance - a.balance)[0];
  if (!top) return 'Kisi customer ka udhaar baaki nahi hai.';
  const age = ageDays(top.oldestDue, now);
  return `Sabse zyada udhaar ${top.name} ka hai: ${inr(top.balance)}` + (age !== undefined ? ` (${age} din purana).` : '.');
}

/** "is hafte kitna kharida?" */
export function answerPurchases(purchases: PurchaseRecord[], period: 'today' | 'week' | 'month', now: Date | string = new Date()): string {
  const from = periodStart(period, now);
  const list = purchases.filter(p => p.at >= from);
  if (!list.length) return `${periodWord[period]} koi kharidi nahi hui.`;
  const total = list.reduce((s, p) => s + p.total, 0);
  const by = new Map<string, number>();
  for (const p of list) by.set(p.supplierName ?? 'Supplier', (by.get(p.supplierName ?? 'Supplier') ?? 0) + p.total);
  const [topName, topAmt] = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
  return `${periodWord[period]} ${inr(total)} ka maal kharida (${list.length} bill).` + (by.size > 1 ? ` Sabse zyada ${topName} se: ${inr(topAmt)}.` : ` Sab ${topName} se.`);
}

/** "is hafte kitna becha?" (from summed day summaries) */
export function answerSales(days: DaySummary[], period: 'today' | 'week' | 'month'): string {
  const t = days.reduce((s, d) => ({ total: s.total + d.total, upi: s.upi + d.upi, cash: s.cash + d.cash, udhaar: s.udhaar + d.udhaarGiven, n: s.n + d.entries }), { total: 0, upi: 0, cash: 0, udhaar: 0, n: 0 });
  if (!t.total) return `${periodWord[period]} koi bikri nahi hui.`;
  return `${periodWord[period]} ${inr(t.total)} ki bikri: UPI ${inr(t.upi)}, cash ${inr(t.cash)}, udhaar ${inr(t.udhaar)}.`;
}

/** "cheeni ka rate kya hai?" Our selling rate, the last buying price, and each supplier's last price. */
export function answerPrice(item: ItemRef, shopItem: ShopItem | undefined, purchases: PurchaseRecord[]): string {
  if (!shopItem) return `${item.name} ka rate abhi list me nahi hai. "${item.name} ka rate 40" bolkar set karo.`;
  const name = spokenName(shopItem);
  const unit = shopItem.unit;
  const parts: string[] = [];
  if (shopItem.sellPrice !== undefined) parts.push(`bechne ka rate ${inr(shopItem.sellPrice)}/${unit}`);
  const sup = supplierPrices(purchases, shopItem.id);
  if (sup.length) parts.push('kharid: ' + sup.slice(0, 3).map(s => `${s.supplierName} ${inr(s.unitPrice)}/${s.unit}`).join(', '));
  else if (shopItem.buyPrice !== undefined) parts.push(`last kharid ${inr(shopItem.buyPrice)}/${unit}`);
  return parts.length ? `${name}: ${parts.join(' · ')}.` : `${name} ka rate abhi set nahi hai.`;
}

/** Which data a question needs (so the API loads only that). */
export const QUESTION_NEEDS: Record<DataQuestion, ('balances' | 'purchases' | 'summary')[]> = {
  dues_total: ['balances'], top_debtor: ['balances'], purchases: ['purchases'], sales: ['summary'], price: ['purchases'],
};
