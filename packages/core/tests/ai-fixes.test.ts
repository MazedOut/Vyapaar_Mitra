// OWNER: Yash (packages/core). Layer 1 checks for the failures found by the AI test run (reports/ai-test-*.md).
// Each fix adds its failing sentences plus 10+ variations to ai-fixes.json; scripts/sync-fix-cases.mjs copies them
// into tests/ai-run/inputs.json so the API run (scripts/ai-test-run.ts) checks them end to end as well.
// save: yes = saved at once (card, no "pakka?"), confirm = asks "pakka?" or goes to L2/L3, no = never saved by L1.
import { describe, it, expect } from 'vitest';
import cases from './ai-fixes.json';
import { understand, demoMemory, Envelope, answerDuesTotal, answerPayablesTotal, asksPayables, entryBlock, amountSaid } from '../src/index';

interface Case {
  fix: string; say: string; intent?: string | string[]; question?: string; party?: string | null; newParty?: boolean;
  amount?: number; route?: string; payables?: boolean; block?: string | null; said?: string; maxConfidence?: number; save?: 'yes' | 'confirm' | 'no' | ('yes' | 'confirm' | 'no')[];
}
const WRITES = new Set(['sale', 'payment_in', 'payment_out', 'purchase', 'price_set', 'stock_signal', 'limit_set', 'reminder', 'order_draft']);
const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

describe('AI test run fixes (L1)', () => {
  for (const c of cases as Case[]) {
    it(`[${c.fix}] ${c.say}`, () => {
      const env = understand(c.say, structuredClone(demoMemory));
      expect(() => Envelope.parse(env)).not.toThrow();
      const a: any = env.action;
      if (c.intent !== undefined) expect(list(c.intent)).toContain(a.intent);
      if (c.question !== undefined) expect(a.question).toBe(c.question);
      if (c.payables !== undefined) expect(asksPayables(c.say)).toBe(c.payables);
      if (c.party === null) expect(a.party?.name).toBeUndefined();
      else if (c.party !== undefined) expect(a.party?.name).toBe(c.party);
      if (c.newParty !== undefined) expect(Boolean(a.party?.isNew)).toBe(c.newParty);
      if (c.amount !== undefined) expect(a.total ?? a.amount ?? a.price ?? a.limit).toBe(c.amount);
      if (c.route !== undefined) expect(env.route).toBe(c.route);
      if (c.maxConfidence !== undefined) expect(env.confidence).toBeLessThanOrEqual(c.maxConfidence);
      // what L1 alone would do with it: save now, ask "pakka?" (or hand over to L2/L3), or never save
      const write = WRITES.has(a.intent);
      // (an entry entryBlock() stops is never saved: apps/api checks it on every layer's result)
      const l1Save = !write || entryBlock(env) ? 'no' : env.route !== 'card' || env.needsConfirm ? 'confirm' : 'yes';
      if (c.block !== undefined) expect(entryBlock(env) ?? null).toBe(c.block);
      if (c.said !== undefined) expect(amountSaid(c.say)).toBe(c.said);
      if (c.save !== undefined) expect(list(c.save)).toContain(l1Save);
    });
  }
});

describe('shop-wide answers (no AI)', () => {
  const balances = [
    { id: 'c1', name: 'A', type: 'customer' as const, balance: 2500 },
    { id: 'c2', name: 'B', type: 'customer' as const, balance: 1650 },
    { id: 'c3', name: 'C', type: 'customer' as const, balance: 1240 },
    { id: 'c4', name: 'D', type: 'customer' as const, balance: 300 },
    { id: 'c5', name: 'E', type: 'customer' as const, balance: 0 },
    { id: 's1', name: 'Sharma Traders', type: 'supplier' as const, balance: 14500 },
    { id: 's2', name: 'Patel Wholesale', type: 'supplier' as const, balance: 8200 },
  ];
  it('dues: count, total and the three biggest', () => {
    expect(answerDuesTotal(balances)).toBe('4 logon ka udhaar baaki hai, total ₹5,690. Sabse zyada: A ₹2,500, B ₹1,650, C ₹1,240. Aapko suppliers ko ₹22,700 dena hai.');
  });
  it('payables: what the shop owes suppliers', () => {
    expect(answerPayablesTotal(balances)).toBe('2 suppliers ko dena hai, total ₹22,700. Sabse zyada: Sharma Traders ₹14,500, Patel Wholesale ₹8,200.');
    expect(answerPayablesTotal(balances.filter(b => b.type === 'customer'))).toBe('Kisi supplier ka paisa baaki nahi hai.');
  });
});

describe('entryBlock: never saved, whatever layer read it', () => {
  const env = (action: any, raw: string) => ({ action, raw, confidence: 0.95, layer: 'L3', route: 'card', needsConfirm: false, confirmReasons: [] }) as any;
  const ramesh = { id: 'c1', name: 'Ramesh Patel' };
  const cash = (n: number) => [{ method: 'cash', amount: n }];
  it.each([
    ['Ramesh ne paise nahi diye', { intent: 'sale', party: ramesh, items: [], total: 0, splits: [] }, 'negation'],   // seen live from L3
    ['Suresh did not pay today', { intent: 'sale', party: ramesh, items: [], total: 0, splits: [] }, 'negation'],
    ['Meena ne abhi tak 200 nahi diye', { intent: 'payment_in', party: ramesh, amount: 200, splits: cash(200) }, 'negation'],
    ['Sharma ka maal abhi nahi aaya', { intent: 'purchase', party: ramesh, items: [], total: 500 }, 'negation'],
    ['kal Ramesh 500 dega', { intent: 'payment_in', party: ramesh, amount: 500, splits: cash(500) }, 'future'],
    ['Suresh will pay 500 tomorrow', { intent: 'payment_in', party: ramesh, amount: 500, splits: cash(500) }, 'future'],
    ['Suresh ne 0 rupaye diye', { intent: 'payment_in', party: ramesh, amount: 0, splits: [] }, 'zero_amount'],
    ['cheeni ka rate 0', { intent: 'sale', items: [{ item: { id: 'i1', name: 'Sugar' }, qty: 1, unit: 'kg', amount: 45 }], total: 45, splits: cash(45) }, 'zero_amount'],
    ['Meena ne -500 diye', { intent: 'payment_in', party: ramesh, amount: 500, splits: cash(500) }, 'negative_amount'],
    ['Ramesh ko minus 200 udhaar', { intent: 'sale', party: ramesh, items: [], total: 200, splits: [{ method: 'udhaar', amount: 200 }] }, 'negative_amount'],
    ['Ramesh ko 2 maggi di, paise nahi diye', { intent: 'sale', party: ramesh, items: [{ item: { id: 'i6', name: 'Maggi' }, qty: 2, unit: 'pkt', amount: 28 }], total: 28, splits: [{ method: 'udhaar', amount: 28 }] }, null],
    ['Ramesh ko 200 ka saman, paise nahi diye', { intent: 'sale', party: ramesh, items: [], total: 200, splits: [{ method: 'udhaar', amount: 200 }] }, null],
    ['Ramesh ki limit 0', { intent: 'limit_set', party: ramesh, limit: 0 }, null],
    ['cheeni aaj se 46 kilo', { intent: 'price_set', item: { id: 'i1', name: 'Sugar' }, price: 46, unit: 'kg' }, null],
    ['Ramesh ko ek packet doodh', { intent: 'sale', party: ramesh, items: [{ item: { id: 'i9', name: 'Milk' }, qty: 1, unit: 'pkt' }], total: 0, splits: [] }, null],
    ['Ramesh ne 500 diye', { intent: 'payment_in', party: ramesh, amount: 500, splits: cash(500) }, null],
    ['Ramesh na 500 aavya', { intent: 'payment_in', party: ramesh, amount: 500, splits: cash(500) }, null],    // Gujarati "na" = of
  ])('%s -> %s', (raw, action, want) => {
    expect(entryBlock(env(action, raw)) ?? null).toBe(want);
  });
});
