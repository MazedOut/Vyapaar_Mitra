// OWNER: Yash (packages/core). Others: read-only.
// Helpers the app and the data layer share about actions: which ones are saved, and the Undo envelope.
import type { Envelope, Intent } from './schema';
import type { ShopMemory } from './memory';
import { safetyCheck, type SafetyContext } from './safety';

/** Intents that become a row in `transactions` (DataPort.saveAction accepts only these). */
export const SAVED_INTENTS = ['sale', 'payment_in', 'purchase', 'payment_out'] as const satisfies readonly Intent[];
export type SavedIntent = (typeof SAVED_INTENTS)[number];

export const isSaved = (env: Envelope): boolean => (SAVED_INTENTS as readonly string[]).includes(env.action.intent);

/** Questions are answered from the database and never saved. */
export const isQuestion = (env: Envelope): boolean =>
  env.action.intent === 'query_balance' || env.action.intent === 'query_summary' || env.action.intent === 'query_data' || env.action.intent === 'advice';

/**
 * The Envelope for the Undo button on a confirmation card (same as saying "last wala galat tha").
 * Always carries needsConfirm + confirmReasons ['undo'], so the app asks "Last entry hata du, pakka?"
 * before calling DataPort.undoLast(). Undo marks the row `undone`; nothing is ever deleted.
 */
export function undoEnvelope(mem: ShopMemory, ctx: SafetyContext & { now?: Date | string } = {}): Envelope {
  const at = new Date(ctx.now ?? Date.now()).toISOString();
  return safetyCheck({ action: { intent: 'undo' }, confidence: 1, layer: 'L1', route: 'card', needsConfirm: true, confirmReasons: ['undo'], raw: 'undo', at }, mem, ctx);
}
