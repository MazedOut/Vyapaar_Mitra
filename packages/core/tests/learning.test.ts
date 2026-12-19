// OWNER: Yash (packages/core). Learning the shop's language (v1.2): corrections are counted per field,
// one fix = a suggestion on the card, two identical fixes = trusted by the parser ("Sikh liya ✓").
import { describe, it, expect } from 'vitest';
import {
  understand, demoMemory, applyEdits, editsFromSuggestion, recordLearned, lookupLearned, toTrainingJsonl,
  Envelope, TRUST_AT, type CardEdits, type ShopMemory,
} from '../src/index';

const fresh = (): ShopMemory => structuredClone(demoMemory);
const NOW = '2026-12-19T06:00:00.000Z';

/** The owner fixes a card: apply the edits and count the corrections in this shop's memory. */
function fix(mem: ShopMemory, sentence: string, edits: CardEdits) {
  const wrong = understand(sentence, mem, { now: NOW });
  const r = applyEdits(wrong, edits, mem);
  if (!r) throw new Error('edit rejected');
  return { wrong, fixed: r.fixed, rows: recordLearned(mem, r.corrections, NOW), corrections: r.corrections };
}
const party = (e: Envelope) => ('party' in e.action ? e.action.party : undefined);
const line0 = (e: Envelope) => ('items' in e.action ? e.action.items[0] : undefined);

describe('a sentence parses wrong -> corrected twice -> parses right', () => {
  it('nickname: "Munna" is Suresh Shah in this shop, not Meena Ben', () => {
    const mem = fresh();
    const S = 'Munna ko 200 udhaar';
    expect(party(understand(S, mem))?.name).toBe('Meena Ben');            // wrong today (fuzzy "muna" ~ "meena")

    const first = fix(mem, S, { partyId: 'c2' });
    expect(first.corrections).toEqual([{ field: 'party', phrase: 'muna', value: 'c2', label: 'Suresh Shah', wrongValue: 'c3' }]);
    expect(party(first.fixed)?.name).toBe('Suresh Shah');                  // this entry is fixed right away
    expect(first.rows[0].count).toBe(1);

    // one correction = suggestion only: the parse is unchanged, the card offers the fix
    const again = understand(S, mem);
    expect(party(again)?.name).toBe('Meena Ben');
    expect(again.learned).toBeUndefined();
    expect(again.suggestions).toEqual([{ field: 'party', phrase: 'muna', value: 'c2', label: 'Suresh Shah' }]);

    // tapping the suggestion is the second identical correction -> trusted
    const second = applyEdits(again, editsFromSuggestion(again, again.suggestions![0]), mem)!;
    const rows = recordLearned(mem, second.corrections, NOW);
    expect(rows[0].count).toBe(TRUST_AT);

    const now = understand(S, mem);
    expect(party(now)?.name).toBe('Suresh Shah');
    expect(party(now)?.score).toBe(1);
    expect(now.learned).toEqual([{ field: 'party', phrase: 'muna', value: 'c2', label: 'Suresh Shah' }]);
    expect(now.suggestions).toBeUndefined();
    // the learned word works in other sentences too, before fuzzy matching
    expect(party(understand('Munna ka kitna baaki?', mem))?.name).toBe('Suresh Shah');
    expect(party(understand('Munna ko 2 kilo cheeni', mem))?.name).toBe('Suresh Shah');
  });

  it('item: "chana" is the shop\'s Chickpeas, not Rice', () => {
    const mem = fresh();
    mem.items.push({ id: 'i11', name: 'Chickpeas', unit: 'kg', aliases: ['kabuli'], sellPrice: 110 });
    const S = 'Ramesh ko 2 kilo chana';
    expect(line0(understand(S, mem))?.item.name).toBe('Rice');

    const first = fix(mem, S, { lines: [{ index: 0, itemId: 'i11' }] });
    expect(line0(first.fixed)).toMatchObject({ item: { id: 'i11', name: 'Chickpeas' }, qty: 2, unit: 'kg', amount: 220 });
    expect(first.fixed.action.intent === 'sale' && first.fixed.action.total).toBe(220);
    expect(understand(S, mem).suggestions?.[0]).toMatchObject({ field: 'item', value: 'i11', index: 0 });

    fix(mem, S, { lines: [{ index: 0, itemId: 'i11' }] });
    const now = understand(S, mem);
    expect(line0(now)).toMatchObject({ item: { id: 'i11', name: 'Chickpeas', heard: 'chana' }, amount: 220 });
    expect(now.learned?.[0]).toMatchObject({ field: 'item', phrase: 'chana', value: 'i11' });
  });
});

describe('learned units and prices', () => {
  it('"ek packet doodh" = ₹30 in this shop (was ₹0: a packet cannot be priced from the litre rate)', () => {
    const mem = fresh();
    const S = 'Ramesh ko ek packet doodh';
    const before = understand(S, mem);
    expect(line0(before)).toMatchObject({ item: { name: 'Milk' }, qty: 1, unit: 'pkt' });
    expect(line0(before)?.amount).toBeUndefined();

    const first = fix(mem, S, { lines: [{ index: 0, amount: 30 }] });
    expect(first.corrections[0]).toMatchObject({ field: 'amount', phrase: 'dudh', value: '30/pkt' });
    expect(first.fixed.action.intent === 'sale' && first.fixed.action.total).toBe(30);
    expect(understand(S, mem).suggestions).toEqual([{ field: 'amount', phrase: 'dudh', value: '30/pkt', label: '₹30/pkt', index: 0 }]);

    fix(mem, S, { lines: [{ index: 0, amount: 30 }] });
    const now = understand(S, mem);
    expect(line0(now)).toMatchObject({ qty: 1, unit: 'pkt', amount: 30 });
    expect(now.action.intent === 'sale' && now.action.total).toBe(30);
    expect(now.learned).toEqual([{ field: 'amount', phrase: 'dudh', value: '30/pkt', label: '₹30/pkt', index: 0 }]);
    // the price is per packet: 3 packets = ₹90
    expect(line0(understand('Ramesh ko 3 packet doodh', mem))?.amount).toBe(90);
    // a spoken litre is still priced from the rate list
    expect(line0(understand('Ramesh ko 1 litre doodh', mem))?.amount).toBe(66);
  });

  it('unit: plain "ek doodh" means one packet here (only when no unit is spoken)', () => {
    const mem = fresh();
    const S = 'Ramesh ko ek doodh';
    expect(line0(understand(S, mem))).toMatchObject({ unit: 'l', amount: 66 });
    fix(mem, S, { lines: [{ index: 0, unit: 'pkt', amount: 30 }] });
    fix(mem, S, { lines: [{ index: 0, unit: 'pkt', amount: 30 }] });
    const now = understand(S, mem);
    expect(line0(now)).toMatchObject({ unit: 'pkt', amount: 30 });
    expect(now.learned?.map(u => u.field)).toEqual(['unit', 'amount']);
    expect(line0(understand('Ramesh ko 2 litre doodh', mem))).toMatchObject({ unit: 'l', amount: 132 });
  });
});

describe('trust rule', () => {
  it('two DIFFERENT fixes of the same words stay suggestions; the parser trusts neither', () => {
    const mem = fresh();
    const S = 'Munna ko 200 udhaar';
    fix(mem, S, { partyId: 'c2' });
    fix(mem, S, { partyId: 'c4' });
    expect(mem.learned?.map(r => r.count)).toEqual([1, 1]);
    expect(lookupLearned(mem, 'party', 'muna').trusted).toBeUndefined();
    expect(party(understand(S, mem))?.name).toBe('Meena Ben');
  });

  it('quantities and whole amounts are recorded but never applied (a misheard number is not language)', () => {
    const mem = fresh();
    const S = 'Ramesh ko 2 kilo cheeni';
    fix(mem, S, { lines: [{ index: 0, qty: 3 }] });
    fix(mem, S, { lines: [{ index: 0, qty: 3 }] });
    fix(mem, 'Suresh ne 500 diye', { amount: 5000 });
    fix(mem, 'Suresh ne 500 diye', { amount: 5000 });
    expect(mem.learned?.filter(r => r.count === 2).map(r => r.field)).toEqual(['qty', 'amount']);
    expect(line0(understand(S, mem))?.qty).toBe(2);
    const pay = understand('Suresh ne 500 diye', mem);
    expect(pay.action.intent === 'payment_in' && pay.action.amount).toBe(500);
    expect(pay.learned).toBeUndefined();
  });

  it('fixing the amount keeps the payment split consistent', () => {
    const mem = fresh();
    const { fixed } = fix(mem, 'Ramesh ko 2 kilo cheeni, 50 UPI baaki udhaar', { amount: 100 });
    expect(fixed.action.intent === 'sale' && fixed.action.splits.map(s => [s.method, s.amount])).toEqual([['upi', 50], ['udhaar', 50]]);
  });

  it('rejects edits that name an unknown party, item or line', () => {
    const mem = fresh();
    const env = understand('Ramesh ko 2 kilo cheeni', mem);
    expect(applyEdits(env, { partyId: 'nope' }, mem)).toBeNull();
    expect(applyEdits(env, { lines: [{ index: 0, itemId: 'nope' }] }, mem)).toBeNull();
    expect(applyEdits(env, { lines: [{ index: 5, qty: 1 }] }, mem)).toBeNull();
  });
});

describe('shop A never affects shop B', () => {
  it('aliases, prices and suggestions stay in the shop that learned them', () => {
    const shopA = fresh();
    const shopB = fresh();
    for (let k = 0; k < 2; k++) {
      fix(shopA, 'Munna ko 200 udhaar', { partyId: 'c2' });
      fix(shopA, 'Ramesh ko ek packet doodh', { lines: [{ index: 0, amount: 30 }] });
    }
    expect(party(understand('Munna ko 200 udhaar', shopA))?.name).toBe('Suresh Shah');
    const b = understand('Munna ko 200 udhaar', shopB);
    expect(party(b)?.name).toBe('Meena Ben');
    expect(b.learned).toBeUndefined();
    expect(b.suggestions).toBeUndefined();
    expect(line0(understand('Ramesh ko ek packet doodh', shopB))?.amount).toBeUndefined();
    expect(shopB.learned).toBeUndefined();
  });
});

describe('training export (JSONL, phrase -> Envelope)', () => {
  it('one valid Envelope per sentence, latest fix wins, no shop data or timestamps', () => {
    const mem = fresh();
    const a = fix(mem, 'Munna ko 200 udhaar', { partyId: 'c2' });
    const b = fix(mem, 'Ramesh ko ek packet doodh', { lines: [{ index: 0, amount: 30 }] });
    const c = fix(mem, 'Munna ko 200 udhaar', { partyId: 'c2' });
    const out = toTrainingJsonl([
      { raw: a.wrong.raw, fixed: a.fixed }, { raw: b.wrong.raw, fixed: b.fixed }, { raw: c.wrong.raw, fixed: c.fixed }, { raw: 'x', fixed: null },
    ]);
    const lines = out.trim().split('\n').map(l => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines.map(l => l.phrase)).toEqual(['Munna ko 200 udhaar', 'Ramesh ko ek packet doodh']);
    for (const l of lines) {
      expect(Envelope.safeParse(l.envelope).success).toBe(true);
      expect(l.envelope.at).toBeUndefined();
      expect(JSON.stringify(l)).not.toMatch(/shop|learned|suggestions/i);
    }
    expect(lines[0].envelope.action.party.name).toBe('Suresh Shah');
    expect(lines[1].envelope.action.total).toBe(30);
    expect(toTrainingJsonl([])).toBe('');
  });
});
