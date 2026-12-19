// OWNER: Yash (packages/core). Others: read-only.
// Smart reorder (FR-18), v1.3. We never count stock: an item is "due" when the shop's own buying rhythm says so
// (today >= last purchase + the average gap between purchases), when the owner said "khatam" after the last
// purchase, or when a standing order (doodh, bread every day) comes round. Pure functions: the data comes in.
import type { ShopItem, ShopMemory } from './memory';
import type { OrderChange } from './schema';
import { toBaseQty } from './parse';

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;
/** Items with no sale, purchase or "khatam" for this many days become inactive (hidden from nudges). */
export const INACTIVE_DAYS = 45;
/** No second reminder to the same customer within this many days. */
export const REMINDER_GAP_DAYS = 3;

/** One purchase (a `transactions` row of kind purchase), with its line items. */
export interface PurchaseRecord {
  id: string;
  at: string;                       // ISO time of the purchase (a bill's own date)
  supplierId?: string;
  supplierName?: string;
  total: number;
  lines: { itemId?: string; name: string; qty: number; unit: string; unitPrice?: number; amount?: number }[];
}
/** The owner said "<item> khatam" (a stock_events row of kind khatam). */
export interface KhatamSignal { id?: string; itemId: string; at: string }
/** A standing order: this item, this qty, every N days (doodh and bread: 1). */
export interface StandingOrder {
  id: string;
  itemId: string;
  itemName?: string;
  qty: number;
  unit: string;
  supplierId?: string;
  supplierName?: string;
  everyDays: number;
  active: boolean;
  lastOrderedAt?: string;
}
/** One line of a supplier order or order draft. */
export interface OrderLine { itemId?: string; name: string; qty: number; unit: string; lastPrice?: number }

export interface ReorderDue {
  itemId: string;
  name: string;                     // the shop's own word for it when known ("Cheeni")
  unit: string;
  reason: 'gap' | 'khatam' | 'standing';
  nudge: string;                    // "Cheeni mangwani hai?"
  lastBoughtAt?: string;
  gapDays?: number;                 // average days between purchases
  daysSince?: number;
  lastQty?: number;
  lastUnit?: string;
  lastPrice?: number;               // per unit, last purchase
  supplierId?: string;              // who it was last bought from
  supplierName?: string;
  standingId?: string;
}

const dayOf = (iso: string) => Math.floor((new Date(iso).getTime() + IST_MS) / DAY_MS);
const round = (n: number) => Math.round(n * 100) / 100;
const titleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase());

/** The name the owner says: the first alias ("cheeni") if there is one, else the item name. */
export function spokenName(item: Pick<ShopItem, 'name' | 'aliases'>): string {
  const a = item.aliases?.find(x => /^[a-z ]+$/i.test(x) && x.length >= 3);
  return titleCase(a ?? item.name);
}
export const nudgeText = (name: string) => `${name} mangwani hai?`;

/** Per item: purchase days (one per IST day), the average gap between them, and the latest purchase line. */
export function purchaseRhythm(purchases: PurchaseRecord[]): Map<string, { days: number[]; gapDays?: number; last: { at: string; qty: number; unit: string; unitPrice?: number; supplierId?: string; supplierName?: string } }> {
  const out = new Map<string, { days: number[]; gapDays?: number; last: { at: string; qty: number; unit: string; unitPrice?: number; supplierId?: string; supplierName?: string } }>();
  const sorted = [...purchases].sort((a, b) => a.at.localeCompare(b.at));
  for (const p of sorted) for (const l of p.lines) {
    if (!l.itemId) continue;
    const r = out.get(l.itemId) ?? { days: [], last: { at: p.at, qty: l.qty, unit: l.unit } };
    const d = dayOf(p.at);
    if (!r.days.includes(d)) r.days.push(d);
    r.last = { at: p.at, qty: l.qty, unit: l.unit, unitPrice: l.unitPrice ?? (l.amount !== undefined && l.qty ? round(l.amount / l.qty) : undefined), supplierId: p.supplierId, supplierName: p.supplierName };
    out.set(l.itemId, r);
  }
  for (const r of out.values()) {
    if (r.days.length < 2) continue;
    const gaps = r.days.slice(1).map((d, i) => d - r.days[i]);
    r.gapDays = Math.max(1, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length));
  }
  return out;
}

/**
 * What to reorder today. An item is due when (a) the owner said "khatam" after its last purchase, or
 * (b) today >= last purchase + average gap (needs 2+ purchase days), or (c) a standing order comes round.
 * Inactive items are skipped. Sorted: khatam first, then the most overdue.
 */
export function dueItems(
  mem: ShopMemory,
  purchases: PurchaseRecord[],
  khatam: KhatamSignal[],
  now: Date | string = new Date(),
  opts: { inactive?: Set<string>; standing?: StandingOrder[] } = {},
): ReorderDue[] {
  const today = dayOf(new Date(now).toISOString());
  const rhythm = purchaseRhythm(purchases);
  const out = new Map<string, ReorderDue & { overdue: number }>();
  const itemOf = (id: string) => mem.items.find(i => i.id === id);
  for (const item of mem.items) {
    if (opts.inactive?.has(item.id)) continue;
    const r = rhythm.get(item.id);
    const name = spokenName(item);
    const base = {
      itemId: item.id, name, unit: item.unit, nudge: nudgeText(name),
      ...(r ? { lastBoughtAt: r.last.at, lastQty: r.last.qty, lastUnit: r.last.unit, lastPrice: r.last.unitPrice ?? item.buyPrice, supplierId: r.last.supplierId, supplierName: r.last.supplierName, daysSince: today - dayOf(r.last.at) } : { lastPrice: item.buyPrice }),
      ...(r?.gapDays ? { gapDays: r.gapDays } : {}),
    };
    const k = khatam.filter(s => s.itemId === item.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (k && (!r || k.at > r.last.at)) { out.set(item.id, { ...base, reason: 'khatam', overdue: 1e6 }); continue; }
    if (r?.gapDays && today >= dayOf(r.last.at) + r.gapDays) out.set(item.id, { ...base, reason: 'gap', overdue: today - dayOf(r.last.at) - r.gapDays });
  }
  for (const s of opts.standing ?? []) {
    if (!s.active || out.has(s.itemId) || opts.inactive?.has(s.itemId)) continue;
    if (s.lastOrderedAt && today < dayOf(s.lastOrderedAt) + s.everyDays) continue;
    const item = itemOf(s.itemId);
    const name = item ? spokenName(item) : titleCase(s.itemName ?? 'Saman');
    out.set(s.itemId, { itemId: s.itemId, name, unit: s.unit, reason: 'standing', nudge: nudgeText(name), lastQty: s.qty, lastUnit: s.unit, lastPrice: item?.buyPrice, supplierId: s.supplierId, supplierName: s.supplierName, standingId: s.id, overdue: 0 });
  }
  return [...out.values()].sort((a, b) => b.overdue - a.overdue).map(({ overdue: _o, ...d }) => d);
}

/**
 * Items to mark inactive: nothing sold, bought or marked "khatam" for INACTIVE_DAYS, and the item is older than that.
 * `lastUsed` = the latest sale/purchase/khatam time per item id; `createdAt` = when each item was added.
 */
export function inactiveItems(items: { id: string; createdAt?: string }[], lastUsed: Map<string, string>, now: Date | string = new Date(), days = INACTIVE_DAYS): Set<string> {
  const cutoff = new Date(now).getTime() - days * DAY_MS;
  const out = new Set<string>();
  for (const it of items) {
    const used = lastUsed.get(it.id);
    const since = used ?? it.createdAt;
    if (since && new Date(since).getTime() < cutoff) out.add(it.id);
  }
  return out;
}

/** Supplier price comparison: the latest price each supplier charged for this item, cheapest first. */
export function supplierPrices(purchases: PurchaseRecord[], itemId: string): { supplierId?: string; supplierName: string; unitPrice: number; unit: string; at: string }[] {
  const latest = new Map<string, { supplierId?: string; supplierName: string; unitPrice: number; unit: string; at: string }>();
  for (const p of purchases) for (const l of p.lines) {
    if (l.itemId !== itemId) continue;
    const unitPrice = l.unitPrice ?? (l.amount !== undefined && l.qty ? round(l.amount / l.qty) : undefined);
    if (unitPrice === undefined || unitPrice <= 0) continue;
    const key = p.supplierId ?? p.supplierName ?? '?';
    const prev = latest.get(key);
    if (!prev || p.at > prev.at) latest.set(key, { supplierId: p.supplierId, supplierName: p.supplierName ?? 'Supplier', unitPrice, unit: l.unit, at: p.at });
  }
  return [...latest.values()].sort((a, b) => a.unitPrice - b.unitPrice);
}

/** Applies voice edits ("atta hatao", "cheeni 5 kilo aur", "dal 10 kilo karo") to an order draft. */
export function applyOrderChanges(lines: OrderLine[], changes: OrderChange[], mem?: ShopMemory): OrderLine[] {
  const out = lines.map(l => ({ ...l }));
  const same = (l: OrderLine, c: OrderChange) => (c.item.id ? l.itemId === c.item.id : l.name.toLowerCase() === c.item.name.toLowerCase());
  for (const c of changes) {
    const i = out.findIndex(l => same(l, c));
    if (c.op === 'remove') { if (i >= 0) out.splice(i, 1); continue; }
    const unit = c.unit ?? (i >= 0 ? out[i].unit : mem?.items.find(x => x.id === c.item.id)?.unit ?? 'kg');
    const qty = c.qty ?? 1;
    if (i < 0) { out.push({ itemId: c.item.id, name: c.item.name, qty, unit, lastPrice: mem?.items.find(x => x.id === c.item.id)?.buyPrice }); continue; }
    const l = out[i];
    const conv = unit === l.unit ? qty : toBaseQty(qty, unit, l.unit);
    if (c.op === 'set') { if (conv !== undefined) l.qty = round(conv); else { l.qty = qty; l.unit = unit; } }
    else if (conv !== undefined) l.qty = round(l.qty + conv);
    else { l.qty = qty; l.unit = unit; }
  }
  return out;
}

/** A scanned bill against the pending order from the same supplier: what did not come, what came extra, qty changes. */
export interface OrderMatch {
  orderId?: string;
  matched: { name: string; qty: number; unit: string }[];
  missing: { name: string; qty: number; unit: string }[];
  extra: { name: string; qty: number; unit: string }[];
  qtyDiff: { name: string; ordered: number; got: number; unit: string }[];
  complete: boolean;
}
export function matchOrder(order: OrderLine[], bill: { itemId?: string; name: string; qty: number; unit: string }[], mem?: ShopMemory, orderId?: string): OrderMatch {
  const res: OrderMatch = { orderId, matched: [], missing: [], extra: [], qtyDiff: [], complete: false };
  const left = bill.map(b => ({ ...b, used: false }));
  for (const o of order) {
    const b = left.find(x => !x.used && (o.itemId ? x.itemId === o.itemId : x.name.toLowerCase() === o.name.toLowerCase()));
    if (!b) { res.missing.push({ name: o.name, qty: o.qty, unit: o.unit }); continue; }
    b.used = true;
    const base = mem?.items.find(i => i.id === o.itemId)?.unit ?? o.unit;
    const want = toBaseQty(o.qty, o.unit, base), got = toBaseQty(b.qty, b.unit, base);
    if (want !== undefined && got !== undefined && Math.abs(want - got) > 0.001) res.qtyDiff.push({ name: o.name, ordered: round(want), got: round(got), unit: base });
    else res.matched.push({ name: o.name, qty: b.qty, unit: b.unit });
  }
  res.extra = left.filter(x => !x.used).map(x => ({ name: x.name, qty: x.qty, unit: x.unit }));
  res.complete = !res.missing.length && !res.qtyDiff.length;
  return res;
}

/** Reminder throttle: a customer may get the next reminder only REMINDER_GAP_DAYS after the last one. */
export function canRemind(lastAt: string | undefined, now: Date | string = new Date(), days = REMINDER_GAP_DAYS): { ok: boolean; nextAt?: string } {
  if (!lastAt) return { ok: true };
  const next = new Date(lastAt).getTime() + days * DAY_MS;
  return next <= new Date(now).getTime() ? { ok: true } : { ok: false, nextAt: new Date(next).toISOString() };
}

/** Polite Hinglish udhaar reminder with the amount and a UPI link (upi://pay?pa=<shop UPI>&am=<amount>&tn=...). */
export function reminderText(shopName: string, customerName: string, amount: number, upiId?: string): { text: string; upi?: string } {
  const first = customerName.split(' ')[0];
  const amt = '₹' + amount.toLocaleString('en-IN');
  const upi = upiId ? `upi://pay?${new URLSearchParams({ pa: upiId, pn: shopName, am: amount.toFixed(2), cu: 'INR', tn: `${shopName} khata` }).toString()}` : undefined;
  const text = `Namaste ${first} ji 🙏 ${shopName} me aapka ${amt} ka hisaab baaki hai. Jab samay mile, chuka dijiye.` +
    (upi ? ` UPI se pay karne ke liye: ${upi}` : '') + ` Dhanyavaad!`;
  return { text, upi };
}

/** Supplier order WhatsApp message, one line per item. */
export function orderMessage(shopName: string, supplierName: string, lines: OrderLine[]): string {
  return `Namaste ${supplierName.split(' ')[0]} ji, ${shopName} se order:\n` +
    lines.map(l => `• ${l.name} ${l.qty} ${l.unit}`).join('\n') + `\nKripya jaldi bhej dijiye. Dhanyavaad.`;
}

/** wa.me link; phone digits only (with country code). No phone: WhatsApp opens the contact picker. */
export function waLink(phone: string | undefined, text: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const to = digits.length === 10 ? '91' + digits : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
