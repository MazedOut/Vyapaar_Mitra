// Runs core-sentences.json (owned by Yash) + data/test-sentences.json (owned by Jaivin).
import { describe, it, expect } from 'vitest';
import coreCases from './core-sentences.json';
import teamCases from '../../../data/test-sentences.json';
const cases = [...coreCases, ...(teamCases as any[]).filter(c => c.intent)];
import { understand, demoMemory, Envelope } from '../src/index';

describe('Layer 1 parser', () => {
  for (const c of cases as any[]) {
    it(c.say, () => {
      const t0 = performance.now();
      const env = understand(c.say, demoMemory);
      expect(performance.now() - t0).toBeLessThan(50);
      expect(() => Envelope.parse(env)).not.toThrow();        // matches the shared contract
      const a: any = env.action;
      expect(a.intent).toBe(c.intent);
      if (c.party) expect(a.party?.name).toBe(c.party);
      if (c.total !== undefined) expect(a.total).toBe(c.total);
      if (c.amount !== undefined) expect(a.amount).toBe(c.amount);
      if (c.price !== undefined) expect(a.price).toBe(c.price);
      if (c.newParty) expect(a.party?.isNew).toBe(true);
      if (c.confirm !== undefined) expect(env.needsConfirm).toBe(c.confirm);
      if (c.splits) {
        const got = Object.fromEntries(a.splits.map((s: any) => [s.method, s.amount]));
        expect(got).toEqual(c.splits);
      }
    });
  }
});
