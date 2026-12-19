// OWNER: Yash (packages/core). Others: read-only.
// Rules the CODE enforces, whatever layer (L1/L2/L3) produced the action (SRS 5.4).
// Run safetyCheck() on EVERY Envelope before showing a card: understand() does it for L1, apps/api for L3.
import type { Envelope, ConfirmReason } from './schema';
import type { ShopMemory } from './memory';
import { normalize, fold } from './normalize';

export interface SafetyContext {
  role?: 'owner' | 'employee';
  employeeLimit?: number;            // employee entries above this need the owner's OK (default 1000)
  currentBalance?: number;           // party's udhaar balance before this entry, if the app knows it
}

/** Money an action moves, in rupees (0 for questions, chat, undo). */
export function moneyOf(env: Envelope): number {
  const a = env.action;
  if ('total' in a) return a.total;
  if ('amount' in a) return a.amount;
  return 0;
}

/** Recomputes needsConfirm + confirmReasons from scratch (any reasons already on env are replaced). */
export function safetyCheck(env: Envelope, mem: ShopMemory, ctx: SafetyContext = {}): Envelope {
  const a = env.action;
  const reasons: ConfirmReason[] = [];
  const money = moneyOf(env);
  if (money > mem.confirmLimit) reasons.push('big_amount');
  if (a.intent === 'undo') reasons.push('undo');
  if ('party' in a && a.party?.isNew && a.intent !== 'query_balance') reasons.push('new_party');
  if (('items' in a && a.items.some(i => i.item.isNew)) || ('item' in a && a.item.isNew)) reasons.push('new_item');
  if ('splits' in a) {
    const paid = a.splits.reduce((s, x) => s + x.amount, 0);
    const target = 'total' in a ? a.total : a.amount;
    if (Math.abs(paid - target) > 0.01) reasons.push('split_mismatch');
    const udhaar = a.splits.filter(s => s.method === 'udhaar').reduce((s, x) => s + x.amount, 0);
    const limit = 'party' in a && a.party?.id ? mem.parties.find(p => p.id === a.party!.id)?.creditLimit : undefined;
    if (udhaar > 0 && limit !== undefined && (ctx.currentBalance ?? 0) + udhaar > limit) reasons.push('over_credit_limit');
  }
  // v1.3: employees never change rates or credit limits (the API also refuses them in employee mode)
  if (ctx.role === 'employee' && (money > (ctx.employeeLimit ?? 1000) || a.intent === 'undo' || a.intent === 'price_set' || a.intent === 'limit_set')) reasons.push('employee_limit');
  return { ...env, needsConfirm: reasons.length > 0, confirmReasons: reasons };
}

// ---------------------------------------------------------------- entries that must never be saved (any layer)

const fset = (w: string[]) => new Set(w.map(fold));
/** Gujarati "na"/"no" mean "of" ("Ramesh na ketla baki"): never negation. */
export const NEGATION_WORDS = fset(['nahi', 'nahin', 'nai', 'nhi', 'nahi', 'nathi', 'not', 'didnt', 'never', 'mat', 'nai']);
export const FUTURE_WORDS = fset(['dega', 'degi', 'denge', 'dengi', 'dunga', 'dungi', 'doonga', 'doongi', 'dega', 'bhejega', 'bhejegi', 'bhejenge', 'chukayega', 'chukayegi',
  'aapshe', 'apshe', 'aapse', 'apse', 'aavshe', 'will', 'tomorrow', 'baadme', 'baad']);
const MONEY_WORDS = fset(['paise', 'paisa', 'pese', 'paisaa', 'rupaye', 'rupay', 'rupiya', 'payment', 'money', 'paisa']);
const ENTRY = new Set(['sale', 'payment_in', 'payment_out', 'purchase', 'price_set']);

export type EntryBlock = 'negation' | 'future' | 'zero_amount' | 'negative_amount';

/**
 * A ₹0 or minus amount said in a sentence that also has a money/entry word ("Suresh ne 0 rupaye diye",
 * "Meena ne -500 diye", "minus 200 udhaar"). No layer may turn such a sentence into an entry.
 */
export function amountSaid(raw: string): 'zero_amount' | 'negative_amount' | undefined {
  const tokens = normalize(raw).tokens;
  if (/(^|[^\p{L}\p{N}])[-−]\s*\d/u.test(raw) || tokens.some(t => t.t === 'minus' || t.t === 'manfi' || t.t === 'negative')) return 'negative_amount';
  if (tokens.some(t => t.n === 0) && tokens.some(t => ENTRY_WORDS.has(t.t))) return 'zero_amount';
  return undefined;
}
const ENTRY_WORDS = fset(['diye', 'diya', 'de', 'die', 'dena', 'jama', 'mile', 'mila', 'bheje', 'udhaar', 'udhar', 'khata', 'likho', 'likh', 'rate', 'bhav', 'daam', 'price',
  'maal', 'aaya', 'aya', 'kharida', 'becha', 'cash', 'upi', 'rupaye', 'rupay', 'rupees', 'paise', 'paid', 'pay', 'aapya', 'chukaya', 'ka', 'ki', 'ke']);

/**
 * Why an entry must NOT be saved, whatever layer read it (SRS 5.4: code, not the AI, decides what is written):
 *  - negative_amount: "-500", "minus 200"
 *  - zero_amount: an entry of ₹0, or a spoken 0 ("cheeni ka rate 0", "maal aaya 0 ka")
 *  - negation: "paise nahi diye", "maal nahi aaya", "did not pay", "udhaar mat dena" on a payment, purchase or rate,
 *    or on a sale with no goods. Goods given and "paise nahi diye" stays a sale on udhaar ("2 maggi di, paise nahi diye").
 *  - future: "kal dega", "will pay": a promise, not a payment
 * Returns undefined for anything else, including credit limits ("limit 0" removes a limit) and stock signals.
 */
export function entryBlock(env: Envelope): EntryBlock | undefined {
  const a = env.action;
  if (!ENTRY.has(a.intent)) return undefined;
  const raw = env.raw ?? '';
  const tokens = normalize(raw).tokens;
  if (amountSaid(raw) === 'negative_amount') return 'negative_amount';
  const money = a.intent === 'price_set' ? a.price : moneyOf(env);
  const negIdx = tokens.findIndex(t => NEGATION_WORDS.has(t.t));
  if (negIdx >= 0) {
    const goodsGiven = 'items' in a && a.items.length > 0;
    const aboutMoney = MONEY_WORDS.has(tokens[negIdx - 1]?.t ?? '') || MONEY_WORDS.has(tokens[negIdx + 1]?.t ?? '');
    if (!(a.intent === 'sale' && (goodsGiven || (aboutMoney && money > 0)))) return 'negation';
  }
  if ((a.intent === 'payment_in' || a.intent === 'payment_out') && tokens.some(t => FUTURE_WORDS.has(t.t))) return 'future';
  // ₹0 moved: a payment or rate of 0, a sale/purchase of nothing for nothing, or a 0 that was said. Goods whose
  // price is not known yet (total 0 from an empty price list) are not "0": L2/L3 or the "pakka?" card price them.
  const goods = 'items' in a && a.items.length > 0;
  if ((money <= 0 && !goods) || amountSaid(raw) === 'zero_amount') return 'zero_amount';
  return undefined;
}
