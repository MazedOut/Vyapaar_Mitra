// OWNER: Ananya (packages/data). In-memory DataPort so the app works before Supabase is ready (VITE_USE_MOCK=1).
// v1.3 (reorder/reminders task, written by Yash's agent, docs/qa/BUGS.md section 8): entries keep their own time (Envelope.at),
// source and line items; "khatam", rate changes, orders, reminders, standing orders, settings and the owner PIN live
// here too, so DATA_MODE=demo behaves like Supabase with migration 006. Nothing is ever deleted: undo marks rows.
import {
  demoMemory, cardText, recordLearned,
  type CorrectionRecord, type DataPort, type Envelope, type KhatamSignal, type LedgerEntry, type OrderLine, type PartyBalance,
  type PinResult, type PurchaseRecord, type ReminderLog, type ShopSettings, type StandingOrder, type SupplierOrder,
} from '@vyapaar/core';

import { demoCustomers } from './customer-demo';
interface Row extends LedgerEntry {
  partyId?: string;
  lines?: PurchaseRecord['lines'];
  source?: string;
  layer?: string;
}

const DAY = 86_400_000;
// Opening balances that mirror supabase/seed.sql, so DATA_MODE=demo tells the same story as the live DB.
// Backdated (2 to 6 days ago) so "today" starts clean and Undo never touches them before a real entry.
// The Sharma purchases also give Sugar a buying rhythm (every 6 days) for the reorder nudge; the two older
// ones were paid the same day, so the balances stay as in seed.sql.
const SEED: { partyId: string; kind: Row['kind']; total: number; udhaar?: number; daysAgo: number; text: string; lines?: Row['lines'] }[] = [
  { partyId: 's1', kind: 'purchase', total: 840, daysAgo: 18, text: 'Sharma Traders: maal aaya (paid)', lines: [{ itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg', unitPrice: 42, amount: 840 }] },
  { partyId: 's1', kind: 'payment_out', total: 840, daysAgo: 18, text: 'Sharma Traders ko ₹840 diye' },
  { partyId: 's1', kind: 'purchase', total: 840, daysAgo: 12, text: 'Sharma Traders: maal aaya (paid)', lines: [{ itemId: 'i1', name: 'Sugar', qty: 20, unit: 'kg', unitPrice: 42, amount: 840 }] },
  { partyId: 's1', kind: 'payment_out', total: 840, daysAgo: 12, text: 'Sharma Traders ko ₹840 diye' },
  { partyId: 'c1', kind: 'sale', total: 1240, udhaar: 1240, daysAgo: 3, text: 'Ramesh Patel: kirana saman (purana udhaar)' },
  { partyId: 'c2', kind: 'sale', total: 650, udhaar: 650, daysAgo: 4, text: 'Suresh Shah: kirana saman (purana udhaar)' },
  { partyId: 'c3', kind: 'sale', total: 320, udhaar: 320, daysAgo: 2, text: 'Meena Ben: kirana saman (purana udhaar)' },
  { partyId: 's1', kind: 'purchase', total: 14500, daysAgo: 6, text: 'Sharma Traders: maal aaya (bill baaki)', lines: [{ itemId: 'i1', name: 'Sugar', qty: 50, unit: 'kg', unitPrice: 43, amount: 2150 }, { itemId: 'i4', name: 'Toor dal', qty: 25, unit: 'kg', unitPrice: 125, amount: 3125 }] },
  { partyId: 's2', kind: 'purchase', total: 8200, daysAgo: 5, text: 'Patel Wholesale: maal aaya (bill baaki)', lines: [{ itemId: 'i1', name: 'Sugar', qty: 25, unit: 'kg', unitPrice: 41, amount: 1025 }, { itemId: 'i3', name: 'Wheat flour', qty: 50, unit: 'kg', unitPrice: 34, amount: 1700 }] },
];

function seedRows(): Row[] {
  return SEED.map((s, i) => ({
    id: `seed-${i + 1}`,
    at: new Date(Date.now() - s.daysAgo * DAY).toISOString(),
    kind: s.kind,
    total: s.total,
    splits: s.udhaar ? [{ method: 'udhaar' as const, amount: s.udhaar }] : s.kind === 'payment_out' ? [{ method: 'cash' as const, amount: s.total }] : [],
    text: s.text,
    status: 'active' as const,
    partyId: s.partyId,
    ...(s.lines ? { lines: s.lines } : {}),
  }));
}

export function createMockData(opts: { seed?: boolean } = {}): DataPort {
  const rows: Row[] = opts.seed ? seedRows() : [];
  const memory = structuredClone(demoMemory);
  // v1.2 learning (written by Yash's agent for the learning task): the latest sentence per learned row, for the export
  const sentences = new Map<string, { raw: string; fixed: Envelope }>();
  // v1.3
  const khatam: (KhatamSignal & { id: string; status: 'active' | 'undone' })[] = [];
  const prices: { id: string; itemId?: string; prev?: number; status: 'active' | 'undone' }[] = [];
  const orders: SupplierOrder[] = [];
  const reminderLog: ReminderLog[] = [];
  const standing: StandingOrder[] = [];
  const settings: ShopSettings = { upiId: memory.upiId, employeeMode: false, hasPin: false, persisted: false };
  const pin = { value: undefined as string | undefined, tries: 0, lockedUntil: 0 };
  const inactive = new Set<string>();

  const udhaarOf = (r: Row) => r.splits.filter(s => s.method === 'udhaar').reduce((a, s) => a + s.amount, 0);
  const balance = (partyId: string) => rows.filter(r => r.partyId === partyId && r.status === 'active').reduce((b, r) =>
    r.kind === 'sale' ? b + udhaarOf(r) : r.kind === 'payment_in' ? b - r.total : r.kind === 'purchase' ? b + r.total : r.kind === 'payment_out' ? b - r.total : b, 0);
  const oldestDue = (partyId: string) => rows.filter(r => r.partyId === partyId && r.status === 'active' && (r.kind === 'purchase' || (r.kind === 'sale' && udhaarOf(r) > 0)))
    .map(r => r.at).sort()[0];
  const toBalance = (id: string): PartyBalance => {
    const p = memory.parties.find(x => x.id === id)!;
    const b = balance(id);
    return { id, name: p.name, type: p.type, phone: p.phone, balance: b, ...(b > 0 ? { oldestDue: oldestDue(id) } : {}) };
  };
  const partyOf = (a: Envelope['action']) => {
    if (!('party' in a) || !a.party) return undefined;
    if (a.party.id) return a.party.id;
    const id = 'p' + (memory.parties.length + 1);           // new party confirmed by the owner
    memory.parties.push({ id, name: a.party.name, type: a.intent === 'purchase' || a.intent === 'payment_out' || a.intent === 'order_draft' ? 'supplier' : 'customer', aliases: [a.party.name.toLowerCase()] });
    return id;
  };
  const checkPin = (p?: string): PinResult | 'no_pin' => {
    if (!pin.value) return 'no_pin';
    if (pin.lockedUntil > Date.now()) return 'locked';
    if (p === pin.value) { pin.tries = 0; return 'ok'; }
    pin.tries += 1;
    if (pin.tries >= 5) pin.lockedUntil = Date.now() + 5 * 60_000;
    return 'wrong';
  };

  return {
    async loadMemory() { return memory; },
    async saveAction(env: Envelope) {
      const a = env.action;
      const at = env.at ? new Date(Math.min(Date.parse(env.at), Date.now())).toISOString() : new Date().toISOString();
      if (a.intent === 'stock_signal') {
        const id = crypto.randomUUID();
        if (a.item.id) { khatam.push({ id, itemId: a.item.id, at, status: 'active' }); inactive.delete(a.item.id); }
        return { id, savedAt: at };
      }
      if (a.intent === 'price_set') {
        const id = crypto.randomUUID();
        const it = a.item.id ? memory.items.find(i => i.id === a.item.id) : undefined;
        prices.push({ id, itemId: it?.id, prev: it?.sellPrice, status: 'active' });
        if (it) it.sellPrice = a.price;
        return { id, savedAt: at };
      }
      if (a.intent === 'order_draft') {
        const id = crypto.randomUUID();
        const supplierId = partyOf(a)!;
        orders.unshift({ id, supplierId, supplierName: memory.parties.find(p => p.id === supplierId)?.name, status: 'pending', at,
          lines: a.items.map((l): OrderLine => ({ itemId: l.item.id, name: l.item.name, qty: l.qty, unit: l.unit, lastPrice: l.unitPrice })) });
        return { id, savedAt: at };
      }
      if (!['sale', 'payment_in', 'purchase', 'payment_out'].includes(a.intent)) throw new Error(`not a saved intent: ${a.intent}`);
      const partyId = partyOf(a);
      const row: Row = {
        id: crypto.randomUUID(), at, kind: a.intent as Row['kind'],
        total: 'total' in a ? a.total : 'amount' in a ? a.amount : 0,
        splits: 'splits' in a ? a.splits : [], text: cardText(env), status: 'active', partyId,
        source: env.source ?? 'voice', layer: env.layer,
        ...('items' in a ? { lines: a.items.map(l => ({ itemId: l.item.id, name: l.item.name, qty: l.qty, unit: l.unit, unitPrice: l.unitPrice, amount: l.amount })) } : {}),
      };
      for (const l of row.lines ?? []) if (l.itemId) inactive.delete(l.itemId);
      rows.push(row);
      return { id: row.id, savedAt: row.at };
    },
    async undoLast() {
      // the entry saved last (not the one with the latest date: a backdated entry can be saved last)
      const r = [...rows].reverse().find(x => x.status === 'active' && !x.id.startsWith('seed-'));
      if (!r) return null;
      r.status = 'undone';
      return { undoneId: r.id };
    },
    async undoById(id) {
      const r = rows.find(x => x.id === id && x.status === 'active');
      if (!r) return null;
      r.status = 'undone';
      return { undoneId: r.id };
    },
    async recordCorrection(c) {
      const [row] = recordLearned(memory, [c]);
      if (!row) throw new Error('recordCorrection: phrase and value are required');
      sentences.set(`${row.field}|${row.phrase}|${row.value}`, { raw: c.raw, fixed: c.fixed });
      return { ...row };
    },
    async listCorrections(): Promise<CorrectionRecord[]> {
      return (memory.learned ?? []).map(r => ({ ...r, raw: '', fixed: null, ...sentences.get(`${r.field}|${r.phrase}|${r.value}`) }));
    },
    async balances(type) { return memory.parties.filter(p => !type || p.type === type).map(p => toBalance(p.id)); },
    async balanceOf(partyId) { return toBalance(partyId); },
    async ledger(partyId, limit = 20) { return rows.filter(r => r.partyId === partyId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit); },
    async todaySummary() {
      const ist = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);   // IST day
      const today = ist(new Date().toISOString());
      const t = rows.filter(r => r.status === 'active' && ist(r.at) === today);
      const sum = (m: string, kinds: string[]) => t.filter(r => kinds.includes(r.kind)).flatMap(r => r.splits).filter(s => s.method === m).reduce((a, s) => a + s.amount, 0);
      const inKinds = ['sale', 'payment_in'];
      return {
        date: today, entries: t.length,
        upi: sum('upi', inKinds), cash: sum('cash', inKinds), card: sum('card', inKinds),
        total: sum('upi', inKinds) + sum('cash', inKinds) + sum('card', inKinds),
        udhaarGiven: sum('udhaar', ['sale']),
        udhaarBack: t.filter(r => r.kind === 'payment_in').reduce((a, r) => a + r.total, 0),
      };
    },
    async khataToken(partyId) { return 'demo-' + partyId; },

    // ---- v1.3 ----
    async purchases(since) {
      return rows.filter(r => r.kind === 'purchase' && r.status === 'active' && r.at >= since).sort((a, b) => a.at.localeCompare(b.at))
        .map(r => ({ id: r.id, at: r.at, supplierId: r.partyId, supplierName: memory.parties.find(p => p.id === r.partyId)?.name, total: r.total, lines: r.lines ?? [] }));
    },
    async khatamSignals() {
      const latest = new Map<string, KhatamSignal>();
      for (const k of khatam) if (k.status === 'active' && (latest.get(k.itemId)?.at ?? '') < k.at) latest.set(k.itemId, { itemId: k.itemId, at: k.at, id: k.id });
      return [...latest.values()];
    },
    async undoStockSignal(id) {
      const k = khatam.find(x => x.id === id && x.status === 'active');
      if (!k) return false;
      k.status = 'undone';
      return true;
    },
    async undoPriceSet(id, itemId, previousPrice) {
      const p = prices.find(x => x.id === id && x.status === 'active');
      if (p) p.status = 'undone';
      const it = memory.items.find(i => i.id === (p?.itemId ?? itemId));
      if (it) it.sellPrice = p ? p.prev : previousPrice;
      return Boolean(p || it);
    },
    async itemActivity() {
      return memory.items.map(i => {
        const used = [
          ...rows.filter(r => r.status === 'active' && r.lines?.some(l => l.itemId === i.id)).map(r => r.at),
          ...khatam.filter(k => k.status === 'active' && k.itemId === i.id).map(k => k.at),
        ].sort().at(-1);
        return { id: i.id, name: i.name, lastUsedAt: used, active: !inactive.has(i.id) && i.active !== false };
      });
    },
    async setItemActive(itemId, active) {
      if (active) inactive.delete(itemId); else inactive.add(itemId);
      const it = memory.items.find(i => i.id === itemId);
      if (it) { if (active) delete it.active; else it.active = false; }
    },
    async reminders(since) { return reminderLog.filter(r => r.at >= since).sort((a, b) => b.at.localeCompare(a.at)); },
    async logReminder(partyId, amount) {
      const id = crypto.randomUUID();
      reminderLog.push({ id, partyId, amount, at: new Date().toISOString(), status: 'sent' });
      return id;
    },
    async dismissReminder(id) { const r = reminderLog.find(x => x.id === id); if (r) r.status = 'dismissed'; },
    async orders(status) { return orders.filter(o => !status?.length || status.includes(o.status)); },
    async setOrderStatus(orderId, status) { const o = orders.find(x => x.id === orderId); if (o) o.status = status; },
    async setCreditLimit(partyId, limit) {
      const p = memory.parties.find(x => x.id === partyId);
      if (!p) throw new Error('setCreditLimit: unknown party');
      if (limit === null || limit <= 0) delete p.creditLimit; else p.creditLimit = limit;
    },
    async standingOrders() {
      return standing.map(s => ({ ...s, itemName: s.itemName ?? memory.items.find(i => i.id === s.itemId)?.name, supplierName: s.supplierName ?? memory.parties.find(p => p.id === s.supplierId)?.name }));
    },
    async saveStandingOrder(s) {
      const ex = s.id ? standing.find(x => x.id === s.id) : undefined;
      if (ex) { Object.assign(ex, s); return { ...ex }; }
      const row: StandingOrder = { ...s, id: crypto.randomUUID() };
      standing.push(row);
      return { ...row };
    },
    async settings() { return { ...settings, hasPin: Boolean(pin.value) }; },
    async saveSettings(s) {
      if (s.upiId !== undefined || (s.employeeMode === false && settings.employeeMode)) {
        const c = checkPin(s.pin);
        if (c !== 'ok' && c !== 'no_pin') return c;
      }
      if (s.upiId !== undefined) {
        if (s.upiId && !/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$/.test(s.upiId)) return 'bad_upi';
        settings.upiId = s.upiId || undefined;
        memory.upiId = settings.upiId;
      }
      if (s.employeeMode !== undefined) settings.employeeMode = s.employeeMode;
      return 'ok';
    },
    async setOwnerPin(oldPin, newPin) {
      if (!/^\d{4,6}$/.test(newPin)) return 'bad_pin';
      const c = checkPin(oldPin);
      if (c !== 'ok' && c !== 'no_pin') return c;
      pin.value = newPin; pin.tries = 0; pin.lockedUntil = 0;
      return 'ok';
    },
    async checkOwnerPin(p) { return checkPin(p); },
    async ownerLockout() { return { tries: pin.tries, lockedUntil: pin.lockedUntil }; },
    ...demoCustomers(memory, rows, toBalance),
  };
}
