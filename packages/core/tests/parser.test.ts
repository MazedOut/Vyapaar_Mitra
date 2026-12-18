// OWNER: Yash (packages/core). Runs core-sentences.json (Yash) + data/test-sentences.json (Jaivin).
// Row fields (all optional except say + intent): party, newParty, item, newItem, qty, unit, total, amount, price,
// splits {method: amount}, route, confirm, reasons [ConfirmReason], lang, demo (true = on the 7 PM demo list).
import { describe, it, expect, afterAll } from 'vitest';
import coreCases from './core-sentences.json';
import teamCases from '../../../data/test-sentences.json';
import { understand, demoMemory, Envelope } from '../src/index';

interface Case {
  say: string; intent: string; lang?: string; demo?: boolean;
  party?: string; newParty?: boolean; item?: string; newItem?: boolean; qty?: number; unit?: string;
  total?: number; amount?: number; price?: number; splits?: Record<string, number>;
  route?: string; confirm?: boolean; reasons?: string[];
}
const cases: Case[] = [...(coreCases as Case[]), ...(teamCases as Case[]).filter(c => c.intent)];
const times: number[] = [];

describe('Layer 1 parser', () => {
  for (const c of cases) {
    it(`${c.lang ? `[${c.lang}] ` : ''}${c.say}`, () => {
      const mem = structuredClone(demoMemory);
      const t0 = performance.now();
      const env = understand(c.say, mem);
      const ms = performance.now() - t0;
      times.push(ms);
      expect(ms).toBeLessThan(50);                                   // NFR: L1 under 50 ms
      expect(() => Envelope.parse(env)).not.toThrow();               // matches the shared contract
      const a: any = env.action;
      expect(a.intent).toBe(c.intent);
      if (c.party) expect(a.party?.name).toBe(c.party);
      if (c.newParty) expect(a.party?.isNew).toBe(true);
      const firstItem = a.items?.[0] ?? (a.item ? { item: a.item } : undefined);
      if (c.item) expect(firstItem?.item.name).toBe(c.item);
      if (c.newItem) expect(firstItem?.item.isNew).toBe(true);
      if (c.qty !== undefined) expect(firstItem?.qty).toBe(c.qty);
      if (c.unit) expect(a.items ? firstItem?.unit : a.unit).toBe(c.unit);
      if (c.total !== undefined) expect(a.total).toBe(c.total);
      if (c.amount !== undefined) expect(a.amount).toBe(c.amount);
      if (c.price !== undefined) expect(a.price).toBe(c.price);
      if (c.route) expect(env.route).toBe(c.route);
      if (c.confirm !== undefined) expect(env.needsConfirm).toBe(c.confirm);
      if (c.reasons) expect(env.confirmReasons).toEqual(c.reasons);
      if (c.splits) {
        const got = Object.fromEntries(a.splits.map((s: any) => [s.method, s.amount]));
        expect(got).toEqual(c.splits);
      }
    });
  }
  afterAll(() => {
    const sorted = [...times].sort((x, y) => x - y);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    console.log(`L1 parser: ${cases.length} sentences (${coreCases.length} core + ${cases.length - coreCases.length} team), median ${median.toFixed(2)} ms`);
  });
});
