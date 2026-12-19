// OWNER: Yash (packages/core). Behaviour tests beyond single sentences: "pakka?", undo, timestamps, learning, contract.
import { describe, it, expect } from 'vitest';
import {
  understand, demoMemory, Envelope, safetyCheck, confirmQuestion, cardText, cardTime, undoEnvelope, isSaved, isQuestion,
  learnAlias, learnFromCorrection, normalize, toBaseQty, type ShopMemory,
} from '../src/index';

const fresh = (): ShopMemory => structuredClone(demoMemory);
const NOW = '2026-12-18T13:30:00.000Z'; // 7:00 pm IST

describe('"pakka?" confirmation', () => {
  it('asks for amounts above confirmLimit, not at or below it', () => {
    const mem = fresh();
    expect(understand('Sharma ko 5000 diye', mem).needsConfirm).toBe(false);
    expect(understand('Sharma ko 5001 diye', mem).confirmReasons).toEqual(['big_amount']);
  });
  it('follows the shop\'s own confirmLimit', () => {
    const mem = { ...fresh(), confirmLimit: 1000 };
    expect(understand('Sharma ko 2 hazaar de diye', mem).confirmReasons).toContain('big_amount');
  });
  it('asks the SRS question for a big payment', () => {
    expect(confirmQuestion(understand('Sharma ko 15000 payment', fresh()))).toBe('₹15,000 Sharma Traders ko, pakka?');
  });
  it('asks on big sales and purchases too', () => {
    const mem = fresh();
    expect(understand('Sharma se 2 bori cheeni aayi 6000', mem).confirmReasons).toContain('big_amount');
    expect(confirmQuestion(understand('Sharma se 2 bori cheeni aayi 6000', mem))).toBe('₹6,000 ka maal Sharma Traders se, pakka?');
  });
  it('asks for new names and says the name', () => {
    expect(confirmQuestion(understand('Naresh ko 3 kilo chawal udhaar', fresh()))).toBe('Naya naam hai: Naresh. Save karu?');
    expect(confirmQuestion(understand('Surf excel khatam', fresh()))).toBe('Naya saman hai: Surf Excel. Save karu?');
  });
  it('flags udhaar over the customer credit limit', () => {
    const env = understand('Ramesh ko 2 kilo cheeni udhaar', fresh(), { currentBalance: 1950 });
    expect(env.confirmReasons).toEqual(['over_credit_limit']);
  });
  it('flags splits that do not add up (L3 output goes through the same check)', () => {
    const mem = fresh();
    const l3: Envelope = { action: { intent: 'payment_in', party: { id: 'c2', name: 'Suresh Shah' }, amount: 300, splits: [{ method: 'upi', amount: 200 }] }, confidence: 0.9, layer: 'L3', route: 'card', needsConfirm: false, confirmReasons: [], raw: 'x' };
    const env = safetyCheck(l3, mem);
    expect(env.confirmReasons).toEqual(['split_mismatch']);
    expect(confirmQuestion(env)).toBe('₹100 baaki udhaar likhu?');
  });
  it('needs owner approval for big employee entries and any employee undo', () => {
    expect(understand('Sharma ko 2000 diye', fresh(), { role: 'employee' }).confirmReasons).toContain('employee_limit');
    expect(understand('Last wala galat tha', fresh(), { role: 'employee' }).confirmReasons).toEqual(['undo', 'employee_limit']);
  });
  it('never asks for plain small entries', () => {
    for (const s of ['Ramesh ko 2 kilo cheeni udhaar', 'Suresh ne 300 diye, 200 UPI baaki cash', 'Maggi khatam', 'Cheeni aaj se 46 kilo'])
      expect(understand(s, fresh()).needsConfirm).toBe(false);
  });
});

describe('undo', () => {
  it('spoken undo and the card Undo button give the same envelope', () => {
    const mem = fresh();
    const spoken = understand('Last wala galat tha', mem, { now: NOW });
    const button = undoEnvelope(mem, { now: NOW });
    for (const env of [spoken, button]) {
      expect(env.action).toEqual({ intent: 'undo' });
      expect(env.needsConfirm).toBe(true);
      expect(env.confirmReasons).toEqual(['undo']);
      expect(env.route).toBe('card');
      expect(confirmQuestion(env)).toBe('Last entry hata du, pakka?');
      expect(() => Envelope.parse(env)).not.toThrow();
    }
  });
  it('undo is not a saved intent; questions are not saved either', () => {
    expect(isSaved(undoEnvelope(fresh()))).toBe(false);
    expect(isSaved(understand('Ramesh ko 2 kilo cheeni udhaar', fresh()))).toBe(true);
    expect(isQuestion(understand('Ramesh ka kitna baaki?', fresh()))).toBe(true);
  });
});

describe('timestamps (split payment with time)', () => {
  it('stamps the envelope and every split with the same time', () => {
    const env = understand('Ramesh ko 2 kilo cheeni, 50 UPI baaki cash', fresh(), { now: NOW });
    expect(env.at).toBe(NOW);
    const a = env.action as Extract<Envelope['action'], { intent: 'sale' }>;
    expect(a.splits).toEqual([{ method: 'upi', amount: 50, paidAt: NOW }, { method: 'cash', amount: 40, paidAt: NOW }]);
    expect(cardTime(env, NOW)).toBe('7:00 pm');
  });
  it('defaults to the current time', () => {
    const before = Date.now();
    const at = Date.parse(understand('Suresh ne 300 diye', fresh()).at!);
    expect(at).toBeGreaterThanOrEqual(before);
    expect(at).toBeLessThanOrEqual(Date.now());
  });
});

describe('shop memory and learning from corrections', () => {
  it('finds items by their local names', () => {
    const mem = fresh();
    for (const [word, name] of [['cheeni', 'Sugar'], ['khand', 'Sugar'], ['chawal', 'Rice'], ['atta', 'Wheat flour'], ['tel', 'Fortune oil'], ['doodh', 'Milk']])
      expect((understand(`Ramesh ko 1 kilo ${word} udhaar`, mem).action as any).items[0].item.name, word).toBe(name);
  });
  it('records the words it heard, for corrections', () => {
    const a = understand('Ramesh bhai ko 2 kilo cheeni udhaar', fresh()).action as any;
    expect(a.party.heard).toBe('ramesh bhai');
    expect(a.items[0].item.heard).toBe('chini');
  });
  it('learnAlias works on the very next sentence (index cache refreshes)', () => {
    const mem = fresh();
    expect((understand('Bablu ko 2 maggi udhaar', mem).action as any).party.isNew).toBe(true);
    expect(learnAlias(mem, 'bablu', 'Ramesh Patel')).toBe(true);
    expect((understand('Bablu ko 2 maggi udhaar', mem).action as any).party.name).toBe('Ramesh Patel');
    expect(learnAlias(mem, 'bablu', 'c1')).toBe(false);          // already known: no change
    expect(learnAlias(mem, 'x', 'c1')).toBe(false);              // too short
    expect(learnAlias(mem, 'pintu', 'Nobody')).toBe(false);      // unknown target
  });
  it('moves an alias that was on the wrong entity', () => {
    const mem = fresh();
    learnAlias(mem, 'chai', 'Milk');
    expect(mem.items.find(i => i.name === 'Tea')!.aliases).not.toContain('chai');
    expect(mem.items.find(i => i.name === 'Milk')!.aliases).toContain('chai');
  });
  it('learnFromCorrection: party fix learns the alias, re-parses and returns a Correction record', () => {
    const mem = fresh();
    const wrong = understand('Bablu ko 2 kilo cheeni udhaar', mem, { now: NOW });
    expect((wrong.action as any).party.isNew).toBe(true);
    expect(wrong.confirmReasons).toContain('new_party');
    const c = learnFromCorrection(mem, wrong, { partyId: 'c1' })!;
    expect(c.learned).toEqual([{ kind: 'party', id: 'c1', alias: 'bablu' }]);
    expect((c.fixed.action as any).party.name).toBe('Ramesh Patel');
    expect(c.fixed.confirmReasons).not.toContain('new_party');
    expect(c.fixed.at).toBe(NOW);
    expect(() => Envelope.parse(c.fixed)).not.toThrow();
    expect((understand('Bablu ne 200 diye', mem).action as any).party.name).toBe('Ramesh Patel');
  });
  it('learnFromCorrection: item fix moves the alias and re-prices the line', () => {
    const mem = fresh();
    const wrong = understand('Ramesh ko 1 litre chai udhaar', mem);   // "chai" -> Tea; owner says it was milk
    expect((wrong.action as any).items[0].item.name).toBe('Tea');
    const c = learnFromCorrection(mem, wrong, { items: [{ index: 0, itemId: 'i9' }] })!;
    const a = c.fixed.action as any;
    expect(a.items[0].item.name).toBe('Milk');
    expect(a.total).toBe(66);
    expect(c.learned).toEqual([{ kind: 'item', id: 'i9', alias: 'chai' }]);
    expect(mem.items.find(i => i.id === 'i10')!.aliases).not.toContain('chai');
  });
  it('learnFromCorrection rejects unknown ids', () => {
    const mem = fresh();
    expect(learnFromCorrection(mem, understand('Pintu ko 200 udhaar', mem), { partyId: 'nope' })).toBeNull();
  });
});

describe('normaliser', () => {
  it('reads number words in all three languages', () => {
    expect(normalize('dhai sau').text).toBe('250');
    expect(normalize('do hazaar paanch sau').text).toBe('2500');
    expect(normalize('पंद्रह हज़ार').text).toBe('15000');
    expect(normalize('પાંચ સો').text).toBe('500');
    expect(normalize('બે હજાર').text).toBe('2000');
    expect(normalize('१५००').text).toBe('1500');
    expect(normalize('૧૫૦૦').text).toBe('1500');
    expect(normalize('15,000').text).toBe('15000');
    expect(normalize('15k').text).toBe('15000');
  });
  it('splits glued honorifics', () => {
    expect(normalize('Rameshbhai').text).toBe('ramesh bhai');
    expect(normalize('Meenaben').text).toBe('mina ben');
  });
  it('converts pack sizes: 1 bori = 50 kg, 1 peti = 24 pkt', () => {
    expect(toBaseQty(2, 'bori', 'kg')).toBe(100);
    expect(toBaseQty(1, 'peti', 'pkt')).toBe(24);
    expect(toBaseQty(500, 'g', 'kg')).toBe(0.5);
    expect(toBaseQty(1, 'bori', 'l')).toBeUndefined();
  });
});

describe('shared contract stays backward compatible', () => {
  it('a v1.0 envelope (no at / paidAt / heard) still parses', () => {
    const v10 = { action: { intent: 'sale', party: { id: 'c1', name: 'Ramesh Patel' }, items: [], total: 90, splits: [{ method: 'udhaar', amount: 90 }] }, confidence: 0.9, layer: 'L3', route: 'card', needsConfirm: false, confirmReasons: [], raw: 'x' };
    expect(() => Envelope.parse(v10)).not.toThrow();
  });
  it('every demo sentence gives card text without throwing', () => {
    for (const s of ['Ramesh ko 2 kilo cheeni udhaar', 'Sharma se 2 bori cheeni aayi', 'Maggi khatam', 'Ramesh ka kitna baaki?', 'Diwali pe kya extra rakhu?'])
      expect(cardText(understand(s, fresh()))).toBeTruthy();
  });
});
