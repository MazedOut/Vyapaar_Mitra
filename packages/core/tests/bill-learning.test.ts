// OWNER: Yash (packages/core). Bill scan + learning (v1.2): matchItem()/matchSupplier() check the shop's learned
// words before fuzzy matching, a "Badlo" fix on a bill card keeps the amounts the supplier printed, and a
// learned sell price is never offered on a purchase line.
import { describe, it, expect } from 'vitest';
import {
  demoMemory, matchItem, matchSupplier, applyEdits, recordLearned, learnedSuggestions, isBillScan, BILL_RAW_PREFIX,
  type CardEdits, type Envelope, type ShopMemory,
} from '../src/index';

const fresh = (): ShopMemory => structuredClone(demoMemory);
const NOW = '2026-12-19T06:00:00.000Z';

/** A purchase saved from a bill photo, as POST /api/scan-bill/confirm builds it. */
function billEnvelope(mem: ShopMemory, supplier: string, lines: { name: string; qty: number; unit: string; rate: number; amount: number }[], total: number): Envelope {
  const s = matchSupplier(supplier, mem);
  return {
    action: {
      intent: 'purchase',
      party: { ...(s.id ? { id: s.id } : {}), name: s.isNew ? supplier : s.name, type: 'supplier', isNew: !!s.isNew, score: s.score, heard: s.heard },
      items: lines.map(l => {
        const m = matchItem(l.name, mem);
        return {
          item: { ...(m.id ? { id: m.id } : {}), name: m.isNew ? l.name : m.name, isNew: !!m.isNew, score: m.score, heard: m.heard },
          qty: l.qty, unit: l.unit as 'kg', unitPrice: l.rate, amount: l.amount,
        };
      }),
      total,
    },
    confidence: 0.9, layer: 'L3', route: 'card', needsConfirm: false, confirmReasons: [],
    raw: `${BILL_RAW_PREFIX}${supplier} — ₹${total}`, at: NOW,
  };
}

function fixBill(mem: ShopMemory, wrong: Envelope, edits: CardEdits) {
  const r = applyEdits(wrong, edits, mem);
  if (!r) throw new Error('edit rejected');
  recordLearned(mem, r.corrections, NOW);
  return r;
}

const KRISTAL = [{ name: 'Kristal M-30', qty: 20, unit: 'kg', rate: 44, amount: 880 }];

describe('bill scan uses the learned-alias layer', () => {
  it('a bill line read wrong -> fixed twice on the card -> the next bill matches it, learned first', () => {
    const mem = fresh();
    expect(matchItem('Kristal M-30', mem).id).toBeUndefined();          // the supplier's grade name: unknown today
    expect(matchSupplier('S.T. Pune', mem).isNew).toBe(true);

    const bill1 = billEnvelope(mem, 'S.T. Pune', KRISTAL, 900);
    expect(isBillScan(bill1)).toBe(true);
    const r1 = fixBill(mem, bill1, { partyId: 's1', lines: [{ index: 0, itemId: 'i1' }] });
    expect(r1.corrections.map(c => [c.field, c.phrase, c.value])).toEqual([['party', 's t pune', 's1'], ['item', 'kristal m 30', 'i1']]);

    // one fix: still a suggestion only, the match is unchanged and the card offers the fix
    expect(matchItem('Kristal M-30', mem).learned).toBeUndefined();
    const bill2 = billEnvelope(mem, 'S.T. Pune', KRISTAL, 900);
    expect(learnedSuggestions(bill2.action, mem).map(s => [s.field, s.value])).toEqual([['party', 's1'], ['item', 'i1']]);

    fixBill(mem, bill2, { partyId: 's1', lines: [{ index: 0, itemId: 'i1' }] });   // the hint tapped = 2nd fix

    const item = matchItem('Kristal M-30', mem);
    expect(item).toMatchObject({ id: 'i1', name: 'Sugar', isNew: false, score: 1, buyPrice: 42 });
    expect(item.learned).toEqual({ field: 'item', phrase: 'kristal m 30', value: 'i1', label: 'Sugar' });
    expect(matchItem('KRISTAL M30 50kg', mem).id).toBeUndefined();     // a different word is not learned
    const sup = matchSupplier('S.T. Pune', mem);
    expect(sup).toMatchObject({ id: 's1', name: 'Sharma Traders', isNew: false });
    expect(sup.learned?.value).toBe('s1');
    expect(matchSupplier('S T Pune Pvt Ltd', mem).id).toBe('s1');      // the business suffix is stripped before lookup
  });

  it('learned words beat fuzzy: a trusted fix wins over a close fuzzy match', () => {
    const mem = fresh();
    expect(matchItem('Chana', mem).id).toBe('i2');                     // fuzzy picks Rice ("chawal") today
    mem.items.push({ id: 'i11', name: 'Chickpeas', unit: 'kg', aliases: ['kabuli'], buyPrice: 80 });
    const bill = billEnvelope(mem, 'Sharma Traders', [{ name: 'Chana', qty: 5, unit: 'kg', rate: 80, amount: 400 }], 400);
    fixBill(mem, bill, { lines: [{ index: 0, itemId: 'i11' }] });
    fixBill(mem, bill, { lines: [{ index: 0, itemId: 'i11' }] });
    expect(matchItem('Chana', mem).id).toBe('i11');
  });

  it('a supplier word learned for a customer never matches a supplier', () => {
    const mem = fresh();
    recordLearned(mem, [{ field: 'party', phrase: 'ramu', value: 'c1' }, { field: 'party', phrase: 'ramu', value: 'c1' }], NOW);
    expect(matchSupplier('Ramu', mem).id).not.toBe('c1');
  });

  it("shop A's bill words never reach shop B", () => {
    const a = fresh();
    const b = fresh();
    const bill = billEnvelope(a, 'S.T. Pune', KRISTAL, 900);
    fixBill(a, bill, { partyId: 's1', lines: [{ index: 0, itemId: 'i1' }] });
    fixBill(a, bill, { partyId: 's1', lines: [{ index: 0, itemId: 'i1' }] });
    expect(matchItem('Kristal M-30', a).id).toBe('i1');
    expect(matchItem('Kristal M-30', b).id).toBeUndefined();
    expect(matchSupplier('S.T. Pune', b).isNew).toBe(true);
    expect(learnedSuggestions(billEnvelope(b, 'S.T. Pune', KRISTAL, 900).action, b)).toEqual([]);
  });
});

describe('bill item names longer than the alias (live Gemini read these as new items)', () => {
  it('matches word by word when every matching word names the same item', () => {
    const mem = fresh();
    expect(matchItem('Cheeni (Sugar)', mem).id).toBe('i1');
    expect(matchItem('Maggi Noodles', mem).id).toBe('i6');
    expect(matchItem('Maggi Noodles 70g', mem).id).toBe('i6');
    expect(matchItem('Toor Dal', mem).id).toBe('i4');
  });

  it('stays new when the words point at different items or at nothing', () => {
    const mem = fresh();
    expect(matchItem('Vim Bar 200g', mem).isNew).toBe(true);
    expect(matchItem('Chai Biscuit', mem).isNew).toBe(true);           // Tea or Parle-G: ambiguous, the owner decides
    expect(matchItem('Kristal M-30', mem).isNew).toBe(true);
  });
});

describe('"Badlo" on a bill card', () => {
  it('keeps the printed line amount and total when only the item is fixed', () => {
    const mem = fresh();
    const bill = billEnvelope(mem, 'Sharma Traders', [...KRISTAL, { name: 'Maggi', qty: 24, unit: 'pkt', rate: 12, amount: 288 }], 1188); // 1168 + 20 freight
    const { fixed } = fixBill(mem, bill, { lines: [{ index: 0, itemId: 'i1' }] });
    const a = fixed.action as Extract<Envelope['action'], { intent: 'purchase' }>;
    expect(a.items[0]).toMatchObject({ item: { id: 'i1', name: 'Sugar' }, amount: 880, unitPrice: 44 });  // not 20 x 42 = 840
    expect(a.total).toBe(1188);                                         // the freight on the printed total stays
  });

  it('moves the total by an edited line amount only', () => {
    const mem = fresh();
    const bill = billEnvelope(mem, 'Sharma Traders', KRISTAL, 900);
    const { fixed } = fixBill(mem, bill, { lines: [{ index: 0, itemId: 'i1', amount: 860 }] });
    expect((fixed.action as { total: number }).total).toBe(880);
  });

  it('a spoken purchase still re-prices from the buy rate (unchanged behaviour)', () => {
    const mem = fresh();
    const spoken: Envelope = { ...billEnvelope(mem, 'Sharma Traders', KRISTAL, 880), raw: 'Sharma se 20 kilo kristal' };
    expect(isBillScan(spoken)).toBe(false);
    const { fixed } = fixBill(mem, spoken, { lines: [{ index: 0, itemId: 'i1' }] });
    expect((fixed.action as { total: number }).total).toBe(840);
  });

  it('never offers a learned sell price on a purchase line', () => {
    const mem = fresh();
    recordLearned(mem, [{ field: 'amount', phrase: 'dudh', value: '30/pkt' }], NOW);
    const bill = billEnvelope(mem, 'Sharma Traders', [{ name: 'Dudh', qty: 10, unit: 'pkt', rate: 26, amount: 260 }], 260);
    expect(learnedSuggestions(bill.action, mem).filter(s => s.field === 'amount')).toEqual([]);
  });
});
