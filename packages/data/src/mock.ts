// OWNER: Ananya (packages/data). In-memory DataPort so the app works before Supabase is ready (VITE_USE_MOCK=1).
import { demoMemory, cardText, recordLearned, type CorrectionRecord, type DataPort, type Envelope, type LedgerEntry, type PartyBalance } from '@vyapaar/core';

interface Row extends LedgerEntry { partyId?: string }

// Opening balances that mirror supabase/seed.sql, so DATA_MODE=demo tells the same story as the live DB.
// Backdated (2 to 6 days ago) so "today" starts clean and Undo never touches them before a real entry.
const SEED: { partyId: string; kind: Row['kind']; total: number; udhaar?: number; daysAgo: number; text: string }[] = [
  { partyId: 'c1', kind: 'sale', total: 1240, udhaar: 1240, daysAgo: 3, text: 'Ramesh Patel: kirana saman (purana udhaar)' },
  { partyId: 'c2', kind: 'sale', total: 650, udhaar: 650, daysAgo: 4, text: 'Suresh Shah: kirana saman (purana udhaar)' },
  { partyId: 'c3', kind: 'sale', total: 320, udhaar: 320, daysAgo: 2, text: 'Meena Ben: kirana saman (purana udhaar)' },
  { partyId: 's1', kind: 'purchase', total: 14500, daysAgo: 6, text: 'Sharma Traders: maal aaya (bill baaki)' },
  { partyId: 's2', kind: 'purchase', total: 8200, daysAgo: 5, text: 'Patel Wholesale: maal aaya (bill baaki)' },
];

function seedRows(): Row[] {
  return SEED.map((s, i) => ({
    id: `seed-${i + 1}`,
    at: new Date(Date.now() - s.daysAgo * 86_400_000).toISOString(),
    kind: s.kind,
    total: s.total,
    splits: s.udhaar ? [{ method: 'udhaar' as const, amount: s.udhaar }] : [],
    text: s.text,
    status: 'active' as const,
    partyId: s.partyId,
  }));
}

export function createMockData(opts: { seed?: boolean } = {}): DataPort {
  const rows: Row[] = opts.seed ? seedRows() : [];
  const memory = structuredClone(demoMemory);
  // v1.2 learning (written by Yash's agent for the learning task): the latest sentence per learned row, for the export
  const sentences = new Map<string, { raw: string; fixed: Envelope }>();
  const udhaarOf = (r: Row) => r.splits.filter(s => s.method === 'udhaar').reduce((a, s) => a + s.amount, 0);
  const balance = (partyId: string) => rows.filter(r => r.partyId === partyId && r.status === 'active').reduce((b, r) =>
    r.kind === 'sale' ? b + udhaarOf(r) : r.kind === 'payment_in' ? b - r.total : r.kind === 'purchase' ? b + r.total : r.kind === 'payment_out' ? b - r.total : b, 0);
  const toBalance = (id: string): PartyBalance => {
    const p = memory.parties.find(x => x.id === id)!;
    return { id, name: p.name, type: p.type, phone: p.phone, balance: balance(id) };
  };

  return {
    async loadMemory() { return memory; },
    async saveAction(env: Envelope) {
      const a = env.action;
      if (!['sale', 'payment_in', 'purchase', 'payment_out'].includes(a.intent)) throw new Error(`not a saved intent: ${a.intent}`);
      let partyId = 'party' in a ? a.party?.id : undefined;
      if ('party' in a && a.party && !a.party.id) {           // new party confirmed by the owner
        partyId = 'p' + (memory.parties.length + 1);
        memory.parties.push({ id: partyId, name: a.party.name, type: a.intent === 'purchase' || a.intent === 'payment_out' ? 'supplier' : 'customer', aliases: [a.party.name.toLowerCase()] });
      }
      const row: Row = {
        id: crypto.randomUUID(), at: new Date().toISOString(), kind: a.intent as Row['kind'],
        total: 'total' in a ? a.total : 'amount' in a ? a.amount : 0,
        splits: 'splits' in a ? a.splits : [], text: cardText(env), status: 'active', partyId,
      };
      rows.push(row);
      return { id: row.id, savedAt: row.at };
    },
    async undoLast() {
      const r = [...rows].reverse().find(x => x.status === 'active');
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
    async ledger(partyId, limit = 20) { return rows.filter(r => r.partyId === partyId).reverse().slice(0, limit); },
    async todaySummary() {
      const today = new Date().toISOString().slice(0, 10);
      const t = rows.filter(r => r.status === 'active' && r.at.startsWith(today));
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
  };
}
