// OWNER: Yash (packages/core). Others: read-only.
// Learning from corrections (FR-17). The owner fixes a card ("Ramu" was Ramesh Patel, "chini" was Sugar):
// the words we heard become an alias of the right party or item, so the same sentence parses right next time.
import type { ShopMemory, ShopParty, ShopItem } from './memory';
import type { Envelope, ItemRef, PartyRef } from './schema';
import type { Correction } from './ports';
import { fold } from './normalize';
import { understand } from './parse';
import { safetyCheck } from './safety';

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
  let fixed = wrong.layer === 'L1' ? understand(wrong.raw, memory, { now: wrong.at }) : undefined;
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
