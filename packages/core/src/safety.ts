// OWNER: Yash (packages/core). Others: read-only.
// Rules the CODE enforces, whatever layer (L1/L2/L3) produced the action (SRS 5.4).
// Run safetyCheck() on EVERY Envelope before showing a card: understand() does it for L1, apps/api for L3.
import type { Envelope, ConfirmReason } from './schema';
import type { ShopMemory } from './memory';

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
