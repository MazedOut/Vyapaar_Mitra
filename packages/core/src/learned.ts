// OWNER: Yash (packages/core). Others: read-only.
// The shop's own language, learned from the owner's fixes on confirmation cards (FR-17, v1.2).
//
// Every fix of one field is a LearnedCorrection row {field, phrase, value, count, lastUsed} (table `corrections`).
// - count 1  -> a SUGGESTION only: the parse is unchanged, the card offers "ramu = Ramesh Patel?" as a one-tap fix.
// - count 2+ -> TRUSTED: the parser uses it before fuzzy matching (party, item), or applies it (unit, price),
//               and the card shows "Sikh liya ✓".
// Two corrections count as identical when field, phrase and value are the same. Learning is per shop:
// it lives in that shop's ShopMemory.learned, loaded from that shop's rows only.
import type { ShopMemory } from './memory';
import type { Envelope, LearnField, LearnedUse } from './schema';
import { fold } from './normalize';

/** Identical corrections needed before the parser trusts a learned value. */
export const TRUST_AT = 2;

/** One learned fact about this shop's language (a row of `corrections`). */
export interface LearnedCorrection {
  field: LearnField;
  phrase: string;          // folded words heard: "ramu", "doodh"
  value: string;           // party/item id, unit ("pkt"), price per unit ("30/pkt"), qty or amount
  wrongValue?: string;     // what the parser had said, for the record and the training export
  count: number;           // identical corrections so far
  lastUsed: string;        // ISO time of the latest one
}

/** One owner fix of one field, as built by applyEdits(). */
export interface FieldCorrection extends LearnedUse {
  wrongValue?: string;
}

/** Same folding as the parser, so "Ramu ", "RAMU" and "रामु" all give one phrase. */
export const normPhrase = (s: string): string => fold(s).replace(/\s+/g, ' ').trim();

export const isTrusted = (r: Pick<LearnedCorrection, 'count'>): boolean => r.count >= TRUST_AT;

/** Fields the parser applies once trusted: names, units and a sale line's price ("30/pkt"). Qty and whole amounts are only recorded. */
export function isLearnable(field: LearnField, value: string): boolean {
  return field === 'party' || field === 'item' || field === 'unit' || (field === 'amount' && parsePriceValue(value) !== undefined);
}

/** "30/pkt" -> { price: 30, unit: 'pkt' }. Only these 'amount' values are applied by the parser. */
export function parsePriceValue(v: string): { price: number; unit: string } | undefined {
  const m = /^(\d+(?:\.\d+)?)\/([a-z]+)$/.exec(v);
  return m ? { price: Number(m[1]), unit: m[2] } : undefined;
}
export const priceValue = (price: number, unit: string): string => `${Math.round(price * 100) / 100}/${unit}`;

/**
 * What this shop has learned for a field + phrase: the best row (most corrections, then most recent).
 * `trusted` when it reached TRUST_AT, else `suggestion`.
 */
export function lookupLearned(mem: ShopMemory, field: LearnField, phrase: string | undefined): { trusted?: LearnedCorrection; suggestion?: LearnedCorrection } {
  if (!phrase || !mem.learned?.length) return {};
  const key = normPhrase(phrase);
  let bestRow: LearnedCorrection | undefined;
  for (const r of mem.learned) {
    if (r.field !== field || r.phrase !== key) continue;
    if (!bestRow || r.count > bestRow.count || (r.count === bestRow.count && r.lastUsed > bestRow.lastUsed)) bestRow = r;
  }
  if (!bestRow) return {};
  return isTrusted(bestRow) ? { trusted: bestRow } : { suggestion: bestRow };
}

/**
 * Adds the owner's fixes to the shop's memory: an identical fix increases `count`, a new one starts at 1.
 * Mutates mem.learned (the parser sees it on the next sentence) and returns the updated rows.
 * The Supabase data layer does the same with the `record_correction` RPC.
 */
export function recordLearned(mem: ShopMemory, fixes: FieldCorrection[], now: Date | string = new Date()): LearnedCorrection[] {
  const at = new Date(now).toISOString();
  mem.learned ??= [];
  return fixes.filter(f => normPhrase(f.phrase)).map(f => {
    const phrase = normPhrase(f.phrase);
    const row = mem.learned!.find(r => r.field === f.field && r.phrase === phrase && r.value === f.value);
    if (row) {
      row.count += 1;
      row.lastUsed = at;
      if (f.wrongValue !== undefined) row.wrongValue = f.wrongValue;
      return row;
    }
    const added: LearnedCorrection = { field: f.field, phrase, value: f.value, wrongValue: f.wrongValue, count: 1, lastUsed: at };
    mem.learned!.push(added);
    return added;
  });
}

/** Card label for a learned value: party/item name, "₹30/pkt", a unit or a number. */
export function learnedLabel(mem: ShopMemory, field: LearnField, value: string): string {
  if (field === 'party') return mem.parties.find(p => p.id === value)?.name ?? value;
  if (field === 'item') return mem.items.find(i => i.id === value)?.name ?? value;
  if (field === 'amount') {
    const p = parsePriceValue(value);
    if (p) return `₹${p.price}/${p.unit}`;
    return `₹${value}`;
  }
  return value;
}

const SUGGEST_FOR = new Set(['sale', 'payment_in', 'purchase', 'payment_out', 'price_set', 'stock_signal', 'order_draft']);
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Fixes the owner made ONCE that disagree with this parse: one-tap hints for the card ("ramu = Ramesh Patel?").
 * Applying one is the second identical correction, which makes it trusted. Only for entries that get saved.
 */
export function learnedSuggestions(a: Envelope['action'], mem: ShopMemory): LearnedUse[] {
  if (!mem.learned?.length || !SUGGEST_FOR.has(a.intent)) return [];
  const out: LearnedUse[] = [];
  const push = (field: LearnField, r: LearnedCorrection, index?: number) =>
    out.push({ field, phrase: r.phrase, value: r.value, label: learnedLabel(mem, field, r.value), ...(index !== undefined ? { index } : {}) });

  if ('party' in a && a.party?.heard) {
    const s = lookupLearned(mem, 'party', a.party.heard).suggestion;
    if (s && s.value !== a.party.id && mem.parties.some(p => p.id === s.value)) push('party', s);
  }
  if ('items' in a) a.items.forEach((l, index) => {
    const heard = l.item.heard;
    if (!heard) return;
    const si = lookupLearned(mem, 'item', heard).suggestion;
    if (si && si.value !== l.item.id && mem.items.some(i => i.id === si.value)) push('item', si, index);
    const su = lookupLearned(mem, 'unit', heard).suggestion;
    if (su && su.value !== l.unit) push('unit', su, index);
    // learned prices are sell prices ("30/pkt"): never hint one on a purchase (bill) line
    const sp = a.intent === 'sale' ? lookupLearned(mem, 'amount', heard).suggestion : undefined;
    const p = sp && parsePriceValue(sp.value);
    if (sp && p && p.unit === l.unit && (l.amount === undefined || round2(l.amount / l.qty) !== p.price)) push('amount', sp, index);
  });
  if ('item' in a && a.item.heard) {
    const si = lookupLearned(mem, 'item', a.item.heard).suggestion;
    if (si && si.value !== a.item.id && mem.items.some(i => i.id === si.value)) push('item', si, 0);
  }
  return out;
}

/**
 * L2/L3 envelopes carry no `heard` words. Copy L1's words for the SAME party and items (by id, else by name),
 * so a fix on an AI-made card is learned under what the owner said ("dudh", not "Milk"), and add the
 * learned suggestions. A party or item the AI chose differently from L1 gets nothing (we cannot know the words).
 */
export function withL1Hints(env: Envelope, l1: Envelope, mem: ShopMemory): Envelope {
  const a = structuredClone(env.action);
  const b = l1.action;
  const same = (x: { id?: string; name: string }, y: { id?: string; name: string }) => (x.id && y.id ? x.id === y.id : fold(x.name) === fold(y.name));
  if ('party' in a && a.party && !a.party.heard && 'party' in b && b.party?.heard && same(a.party, b.party)) a.party.heard = b.party.heard;
  const l1Items = 'items' in b ? b.items.map(l => l.item) : 'item' in b ? [b.item] : [];
  const heardFor = (ref: { id?: string; name: string }) => l1Items.find(i => i.heard && same(ref, i))?.heard;
  if ('items' in a) for (const l of a.items) if (!l.item.heard) { const h = heardFor(l.item); if (h) l.item.heard = h; }
  if ('item' in a && !a.item.heard) { const h = heardFor(a.item); if (h) a.item.heard = h; }
  const { suggestions: _s, learned: _l, ...rest } = env;
  const suggestions = learnedSuggestions(a, mem);
  return { ...rest, action: a, ...(suggestions.length ? { suggestions } : {}) };
}

/** A row of the training export: what the owner said and the Envelope it should have produced. */
export interface TrainingRow {
  raw: string;
  fixed?: Envelope | null;
}

/**
 * Corrections -> JSONL for fine-tuning a small model later (Gemma): one {"phrase", "envelope"} per line,
 * one line per sentence (the latest fix wins). Timestamps, layer and learning metadata are dropped:
 * the target is what the sentence means, not when or how it was parsed. Never includes shop ids.
 */
export function toTrainingJsonl(rows: TrainingRow[]): string {
  const bySentence = new Map<string, Envelope>();
  for (const r of rows) {
    const phrase = r.raw?.trim();
    if (!phrase || !r.fixed?.action) continue;
    const { action, confidence: _c, layer: _l, at: _at, normalized: _n, learned: _le, suggestions: _s, raw: _r, ...rest } = r.fixed;
    bySentence.set(phrase, { ...rest, action, confidence: 1, layer: 'L1', raw: phrase });
  }
  return [...bySentence].map(([phrase, envelope]) => JSON.stringify({ phrase, envelope })).join('\n') + (bySentence.size ? '\n' : '');
}
