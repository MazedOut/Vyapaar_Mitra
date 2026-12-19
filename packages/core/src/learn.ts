// OWNER: Yash (packages/core). Others: read-only.
// Learning from corrections (FR-17). The owner fixes a card ("Ramu" was Ramesh Patel, "chini" was Sugar):
// the words we heard become an alias of the right party or item, so the same sentence parses right next time.
//
// v1.2: the product path is applyEdits() + recordLearned() (learned.ts): every field the owner fixes on a card is
// counted, and the parser trusts it only after 2 identical fixes. learnAlias()/learnFromCorrection() below are the
// v1.1 one-shot API (an alias on the first fix), kept for older callers.
import type { ShopMemory, ShopParty, ShopItem } from './memory';
import type { Envelope, ItemRef, LearnedUse, PartyRef, PayMethod, Split } from './schema';
import type { Correction } from './ports';
import { fold } from './normalize';
import { understand, toBaseQty } from './parse';
import { safetyCheck, type SafetyContext } from './safety';
import { learnedLabel, normPhrase, parsePriceValue, priceValue, type FieldCorrection } from './learned';

type Entity = ShopParty | ShopItem;

/**
 * Adds `heard` as an alias of the party or item whose id or name is `correct`, and removes the same alias
 * from any other entity of the same kind (it was wrong there). Mutates `memory`; the parser picks it up on
 * the next call. Returns true if memory changed.
 */
export function learnAlias(memory: ShopMemory, heard: string, correct: string): boolean {
  const alias = fold(heard.trim());
  if (alias.length < 2) return false;
  const lists: Entity[][] = [memory.parties, memory.items];
  for (const list of lists) {
    const target = list.find(x => x.id === correct) ?? list.find(x => fold(x.name) === fold(correct));
    if (!target) continue;
    let changed = false;
    for (const other of list) {
      if (other === target || !other.aliases?.some(a => fold(a) === alias)) continue;
      other.aliases = other.aliases.filter(a => fold(a) !== alias);
      changed = true;
    }
    if (fold(target.name) !== alias && !target.aliases?.some(a => fold(a) === alias)) {
      target.aliases = [...(target.aliases ?? []), alias];
      changed = true;
    }
    return changed;
  }
  return false;
}

/** What the owner corrected on a card. `items[].index` is the line number in action.items (0 for price_set / stock_signal). */
export interface CorrectionFix {
  partyId?: string;
  items?: { index: number; itemId: string }[];
}

/**
 * Applies an owner's fix: learns the aliases, then returns the corrected Envelope plus a Correction record
 * for DataPort.saveCorrection (table `corrections`). Returns null if the fix names an unknown id.
 * Mutates `memory` (aliases). Save `result.fixed` instead of the wrong envelope.
 */
export function learnFromCorrection(memory: ShopMemory, wrong: Envelope, fix: CorrectionFix): Correction | null {
  const a = wrong.action;
  const learned: Correction['learned'] = [];
  const party = fix.partyId ? memory.parties.find(p => p.id === fix.partyId) : undefined;
  if (fix.partyId && !party) return null;
  const items = (fix.items ?? []).map(f => ({ ...f, ref: memory.items.find(i => i.id === f.itemId) }));
  if (items.some(i => !i.ref)) return null;

  if (party && 'party' in a && a.party?.heard && learnAlias(memory, a.party.heard, party.id)) learned.push({ kind: 'party', id: party.id, alias: fold(a.party.heard) });
  for (const f of items) {
    const heard = 'items' in a ? a.items[f.index]?.item.heard : 'item' in a && f.index === 0 ? a.item.heard : undefined;
    if (heard && learnAlias(memory, heard, f.ref!.id)) learned.push({ kind: 'item', id: f.ref!.id, alias: fold(heard) });
  }

  // Re-parse with the new aliases: this also re-prices lines. Use it only if it really gives the fixed refs.
  let fixed = wrong.layer === 'L1' ? understand(wrong.raw, memory, { now: wrong.at, fixedAt: wrong.at }) : undefined;
  const ok = (e: Envelope) => {
    const b = e.action;
    if (b.intent !== a.intent) return false;
    if (party && (!('party' in b) || b.party?.id !== party.id)) return false;
    return items.every(f => ('items' in b ? b.items[f.index]?.item.id : 'item' in b && f.index === 0 ? b.item.id : undefined) === f.itemId);
  };
  if (!fixed || !ok(fixed)) fixed = patch(wrong, party, items.map(i => ({ index: i.index, ref: i.ref! })), memory);
  return { raw: wrong.raw, wrong, fixed, layer: wrong.layer, learned };
}

/** Fallback when re-parsing does not reproduce the fix: swap the refs, keep amounts, re-run the safety rules. */
function patch(env: Envelope, party: ShopParty | undefined, items: { index: number; ref: ShopItem }[], memory: ShopMemory): Envelope {
  const action = structuredClone(env.action);
  const pRef = (p: ShopParty): PartyRef => ({ id: p.id, name: p.name, type: p.type, score: 1 });
  const iRef = (i: ShopItem): ItemRef => ({ id: i.id, name: i.name, score: 1 });
  if (party && 'party' in action) action.party = pRef(party);
  for (const f of items) {
    if ('items' in action && action.items[f.index]) action.items[f.index].item = iRef(f.ref);
    else if ('item' in action && f.index === 0) action.item = iRef(f.ref);
  }
  return safetyCheck({ ...env, action, confidence: 1 }, memory);
}

// ---------------------------------------------------------------------------------------------------------------
// v1.2: card edits -> corrected Envelope + one FieldCorrection per changed field

/** What the owner changed on a confirmation card or the "pakka?" sheet. Line `index` is in action.items (0 for price_set / stock_signal). */
export interface CardEdits {
  partyId?: string;
  lines?: { index: number; itemId?: string; qty?: number; unit?: string; amount?: number }[];
  /** Payment amount, the new rate of a price_set, or the total of an entry. */
  amount?: number;
}

/** `raw` of an entry saved from a bill photo (POST /api/scan-bill/confirm): "Bill scan: <supplier> (<date>) — ₹<total>". */
export const BILL_RAW_PREFIX = 'Bill scan: ';
/** A purchase saved from a bill photo. Its line amounts and total are what the supplier printed, not our rates. */
export const isBillScan = (env: Envelope): boolean => env.action.intent === 'purchase' && env.raw.startsWith(BILL_RAW_PREFIX);

/**
 * Applies the owner's edits. Returns the corrected Envelope (re-priced, splits adjusted, safety rules re-run)
 * and the field corrections to learn from, or null if an edit names an unknown party/item/line.
 * Learnable: party, item, unit and a sale line's price ("30/pkt"). Qty and whole-entry amounts are recorded
 * (training data) but the parser never applies them: a misheard number is not the shop's language.
 */
export function applyEdits(wrong: Envelope, edits: CardEdits, mem: ShopMemory, ctx: SafetyContext = {}): { fixed: Envelope; corrections: FieldCorrection[] } | null {
  const action = structuredClone(wrong.action);
  const corrections: FieldCorrection[] = [];
  const add = (c: FieldCorrection) => { const phrase = normPhrase(c.phrase); if (phrase) corrections.push({ ...c, phrase }); };
  const sentence = wrong.normalized ?? wrong.raw;
  // A bill's printed amounts stay when a misread item, qty or unit is fixed; only edited amounts move the total.
  const bill = isBillScan(wrong);
  const billLines = () => ('items' in action ? sum(action.items.map(l => l.amount ?? 0)) : 0);
  const billLinesBefore = billLines();

  if (edits.partyId) {
    if (!('party' in action)) return null;
    const p = mem.parties.find(x => x.id === edits.partyId);
    if (!p) return null;
    const old = action.party;
    if (old?.id !== p.id) {
      add({ field: 'party', phrase: old?.heard ?? old?.name ?? '', value: p.id, label: p.name, wrongValue: old ? old.id ?? `new:${old.name}` : undefined });
      action.party = { id: p.id, name: p.name, type: p.type, score: 1, ...(old?.heard ? { heard: old.heard } : {}) };
    }
  }

  const side = action.intent === 'purchase' ? 'buy' : 'sell';
  for (const e of edits.lines ?? []) {
    if ('items' in action) {
      const l = action.items[e.index];
      if (!l) return null;
      const phrase = l.item.heard ?? l.item.name;
      let reprice = false;
      if (e.itemId && e.itemId !== l.item.id) {
        const it = mem.items.find(x => x.id === e.itemId);
        if (!it) return null;
        add({ field: 'item', phrase, value: it.id, label: it.name, wrongValue: l.item.id ?? `new:${l.item.name}`, index: e.index });
        l.item = { id: it.id, name: it.name, score: 1, ...(l.item.heard ? { heard: l.item.heard } : {}) };
        if (toBaseQty(l.qty, l.unit, it.unit) === undefined) l.unit = it.unit;
        reprice = true;
      }
      if (e.qty !== undefined && e.qty > 0 && e.qty !== l.qty) {
        add({ field: 'qty', phrase, value: String(e.qty), wrongValue: String(l.qty), index: e.index });
        l.qty = e.qty;
        reprice = true;
      }
      if (e.unit && e.unit !== l.unit) {
        add({ field: 'unit', phrase, value: e.unit, label: e.unit, wrongValue: l.unit, index: e.index });
        l.unit = e.unit;
        reprice = true;
      }
      const it = mem.items.find(x => x.id === l.item.id);
      const base = it ? toBaseQty(l.qty, l.unit, it.unit) : undefined;
      if (e.amount !== undefined && e.amount >= 0 && e.amount !== l.amount) {
        // a sale line's price is the shop's own rate for what it calls this ("ek packet doodh" = ₹30)
        if (action.intent === 'sale') {
          const v = priceValue(e.amount / l.qty, l.unit);
          add({ field: 'amount', phrase, value: v, label: learnedLabel(mem, 'amount', v), wrongValue: l.amount !== undefined ? priceValue(l.amount / l.qty, l.unit) : undefined, index: e.index });
        }
        l.amount = round(e.amount);
        l.unitPrice = base ? round(e.amount / base) : undefined;
      } else if (reprice && bill && l.amount !== undefined) {
        l.unitPrice = base ? round(l.amount / base) : l.unitPrice;
      } else if (reprice && (action.intent === 'sale' || l.amount !== undefined)) {
        const price = side === 'buy' ? it?.buyPrice : it?.sellPrice;
        if (price !== undefined && base !== undefined) { l.unitPrice = price; l.amount = round(base * price); }
        else { l.unitPrice = undefined; l.amount = undefined; }
      }
    } else if ('item' in action && e.index === 0) {
      const phrase = action.item.heard ?? action.item.name;
      if (e.itemId && e.itemId !== action.item.id) {
        const it = mem.items.find(x => x.id === e.itemId);
        if (!it) return null;
        add({ field: 'item', phrase, value: it.id, label: it.name, wrongValue: action.item.id ?? `new:${action.item.name}`, index: 0 });
        action.item = { id: it.id, name: it.name, score: 1, ...(action.item.heard ? { heard: action.item.heard } : {}) };
      }
      if (e.unit && action.intent === 'price_set' && e.unit !== action.unit) {
        add({ field: 'unit', phrase, value: e.unit, label: e.unit, wrongValue: action.unit, index: 0 });
        action.unit = e.unit;
      }
    } else return null;
  }

  // totals and splits follow the lines; an explicit amount wins
  const wholeAmount = (old: number, now: number) =>
    add({ field: 'amount', phrase: sentence, value: String(now), wrongValue: String(old) });
  if (action.intent === 'sale') {
    const old = action.total;
    const linesTotal = action.items.length && action.items.every(l => l.amount !== undefined) ? sum(action.items.map(l => l.amount)) : undefined;
    let total = old;
    if (edits.amount !== undefined && edits.amount !== old) { total = round(edits.amount); wholeAmount(old, total); }
    else if (edits.lines?.length && linesTotal !== undefined) total = linesTotal;
    if (total !== old) { action.total = total; action.splits = rescale(action.splits, total, action.party ? 'udhaar' : 'cash'); }
  } else if (action.intent === 'purchase') {
    const old = action.total;
    if (edits.amount !== undefined && edits.amount !== old) { action.total = round(edits.amount); wholeAmount(old, action.total); }
    else if (bill) action.total = round(old + billLines() - billLinesBefore);
    else if (edits.lines?.length && action.items.length && action.items.every(l => l.amount !== undefined)) action.total = sum(action.items.map(l => l.amount));
  } else if (action.intent === 'payment_in' || action.intent === 'payment_out') {
    if (edits.amount !== undefined && edits.amount > 0 && edits.amount !== action.amount) {
      wholeAmount(action.amount, round(edits.amount));
      action.amount = round(edits.amount);
      action.splits = rescale(action.splits, action.amount, 'cash');
    }
  } else if (action.intent === 'price_set') {
    if (edits.amount !== undefined && edits.amount > 0) action.price = round(edits.amount);   // the rate list, not language
  } else if (action.intent === 'limit_set') {
    if (edits.amount !== undefined && edits.amount >= 0) action.limit = round(edits.amount);  // v1.3: the owner's number, not language
  }

  const { learned: _l, suggestions: _s, ...rest } = wrong;
  const fixed = safetyCheck({ ...rest, action, confidence: 1 }, mem, ctx);
  return { fixed, corrections };
}

/** A card suggestion ("ramu = Ramesh Patel?") as edits: applying it is the second identical correction. */
export function editsFromSuggestion(env: Envelope, s: LearnedUse): CardEdits {
  const index = s.index ?? 0;
  switch (s.field) {
    case 'party': return { partyId: s.value };
    case 'item': return { lines: [{ index, itemId: s.value }] };
    case 'unit': return { lines: [{ index, unit: s.value }] };
    case 'amount': {
      const p = parsePriceValue(s.value);
      const l = 'items' in env.action ? env.action.items[index] : undefined;
      return p && l ? { lines: [{ index, amount: round(p.price * l.qty) }] } : {};
    }
    default: return {};
  }
}

function rescale(splits: Split[], total: number, def: PayMethod): Split[] {
  if (splits.length <= 1) return [{ ...splits[0], method: splits[0]?.method ?? def, amount: total }];
  const others = splits.slice(0, -1);
  const rest = round(total - sum(others.map(s => s.amount)));
  if (rest < 0) return [{ ...splits[splits.length - 1], amount: total }];
  return [...others, { ...splits[splits.length - 1], amount: rest }];
}
const sum = (xs: (number | undefined)[]) => round(xs.reduce<number>((a, b) => a + (b ?? 0), 0));
const round = (n: number) => Math.round(n * 100) / 100;
