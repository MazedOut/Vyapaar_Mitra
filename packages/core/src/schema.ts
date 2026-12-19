// OWNER: Yash (packages/core). SHARED CONTRACT: only Yash edits this file. Others: read-only, request changes in requests/<name>.md.
// The contract shared by every AI layer (L1 parser, L2 Gemma, L3 Gemini), the app and the backend.
// Any layer that understands a sentence must return an Envelope that passes `Envelope.parse()`.
//
// Contract changelog (newest first). Rule: fields are only ever ADDED as optional, never renamed or removed,
// so code written against an older version keeps compiling. Full reference: docs/core/README.md.
//   v1.3 (19 Dec 2026): + Envelope.source; + intents limit_set, query_data, order_edit, advice (smart reorder, Q&A, credit limit).
//   v1.2 (19 Dec 2026): + LearnField, LearnedUse; + Envelope.learned, + Envelope.suggestions (learning the shop's language).
//   v1.1 (18 Dec 2026): + Envelope.at, + Split.paidAt (timestamps); + PartyRef.heard, + ItemRef.heard (learning from corrections).
//   v1.0 (18 Dec 2026): initial contract.
import { z } from 'zod';

export const PayMethod = z.enum(['upi', 'cash', 'card', 'udhaar']);
export type PayMethod = z.infer<typeof PayMethod>;

export const Split = z.object({
  method: PayMethod,
  amount: z.number().nonnegative(),   // rupees
  paidAt: z.string().optional(),      // v1.1: ISO time the money moved (L1 sets it to Envelope.at); data layer -> payment_splits.paid_at
});
export type Split = z.infer<typeof Split>;

export const PartyRef = z.object({
  id: z.string().optional(),          // undefined when isNew
  name: z.string(),
  type: z.enum(['customer', 'supplier']).optional(),
  isNew: z.boolean().optional(),
  score: z.number().optional(),       // fuzzy match quality 0..1 (1 = exact)
  heard: z.string().optional(),       // v1.1: the words that were matched (folded Latin), e.g. "ramesh bhai"; used by learnFromCorrection()
});
export type PartyRef = z.infer<typeof PartyRef>;

export const ItemRef = z.object({
  id: z.string().optional(),
  name: z.string(),
  isNew: z.boolean().optional(),
  score: z.number().optional(),
  heard: z.string().optional(),       // v1.1: the words that were matched, e.g. "chini"
});
export type ItemRef = z.infer<typeof ItemRef>;

export const LineItem = z.object({
  item: ItemRef,
  qty: z.number().positive(),
  unit: z.string(),                   // kg, g, l, ml, pc, pkt, peti, bori, dozen
  unitPrice: z.number().optional(),   // price per item.unit
  amount: z.number().optional(),      // qty converted * unitPrice
});
export type LineItem = z.infer<typeof LineItem>;

/** v1.3: data questions answered locally (no AI). */
export const DataQuestion = z.enum(['dues_total', 'top_debtor', 'purchases', 'sales', 'price']);
export type DataQuestion = z.infer<typeof DataQuestion>;

/** v1.3: one change to the open order draft. add = qty more, set = exactly qty, remove = drop the line. */
export const OrderChange = z.object({
  item: ItemRef,
  op: z.enum(['add', 'set', 'remove']),
  qty: z.number().positive().optional(),
  unit: z.string().optional(),
});
export type OrderChange = z.infer<typeof OrderChange>;

/** v1.3: how the entry reached us. Stored as transactions.source. */
export const EntrySource = z.enum(['voice', 'text', 'photo']);
export type EntrySource = z.infer<typeof EntrySource>;

export const Action = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('sale'), party: PartyRef.optional(), items: z.array(LineItem), total: z.number(), splits: z.array(Split) }),
  z.object({ intent: z.literal('payment_in'), party: PartyRef, amount: z.number().positive(), splits: z.array(Split) }),
  z.object({ intent: z.literal('purchase'), party: PartyRef, items: z.array(LineItem), total: z.number() }),
  z.object({ intent: z.literal('payment_out'), party: PartyRef, amount: z.number().positive(), splits: z.array(Split) }),
  z.object({ intent: z.literal('price_set'), item: ItemRef, price: z.number().positive(), unit: z.string() }),
  z.object({ intent: z.literal('stock_signal'), item: ItemRef }),
  z.object({ intent: z.literal('order_draft'), party: PartyRef, items: z.array(LineItem) }),
  z.object({ intent: z.literal('query_balance'), party: PartyRef }),
  z.object({ intent: z.literal('query_summary'), period: z.enum(['today', 'week', 'month']) }),
  z.object({ intent: z.literal('reminder'), party: PartyRef }),
  z.object({ intent: z.literal('undo') }),
  z.object({ intent: z.literal('chat'), text: z.string() }),
  // v1.3: "Ramesh ki limit 2000" (0 = no limit). Saved with a card + Undo.
  z.object({ intent: z.literal('limit_set'), party: PartyRef, limit: z.number().nonnegative() }),
  // v1.3: a question answered from the shop's own data, never by an AI ("sabse zyada udhaar kiska?").
  z.object({ intent: z.literal('query_data'), question: DataQuestion, period: z.enum(['today', 'week', 'month']).optional(), subject: ItemRef.optional() }),
  // v1.3: voice edits of the open supplier order draft ("atta hatao", "cheeni 5 kilo aur").
  z.object({ intent: z.literal('order_edit'), changes: z.array(OrderChange).min(1) }),
  // v1.3: an advice question ("Diwali ke liye kya stock karu?"): Gemini answers with this shop's data, labelled "Salah".
  z.object({ intent: z.literal('advice'), text: z.string(), about: PartyRef.optional() }),
]);
export type Action = z.infer<typeof Action>;
export type Intent = Action['intent'];

/** v1.2: a card field the owner can correct, and that the shop's memory can learn. */
export const LearnField = z.enum(['party', 'item', 'qty', 'unit', 'amount']);
export type LearnField = z.infer<typeof LearnField>;

/**
 * v1.2: one piece of the shop's learned language, applied to (or suggested for) this sentence.
 * phrase = the words heard (folded Latin, e.g. "ramu", "doodh"); value = a party or item id, a unit,
 * or a price per unit like "30/pkt"; label = what the card shows ("Ramesh Patel", "₹30/pkt");
 * index = the line in action.items (item, unit, amount).
 */
export const LearnedUse = z.object({
  field: LearnField,
  phrase: z.string(),
  value: z.string(),
  label: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
});
export type LearnedUse = z.infer<typeof LearnedUse>;

export const ConfirmReason = z.enum(['big_amount', 'undo', 'new_party', 'new_item', 'split_mismatch', 'over_credit_limit', 'employee_limit']);
export type ConfirmReason = z.infer<typeof ConfirmReason>;

export const Envelope = z.object({
  action: Action,
  confidence: z.number().min(0).max(1),
  layer: z.enum(['L1', 'L2', 'L3']),
  // card   = show confirmation card (save, with Undo)
  // answer = a question: answer from DB, save nothing
  // l3     = send to cloud LLM (low confidence or chat/advice)
  route: z.enum(['card', 'answer', 'l3']),
  needsConfirm: z.boolean(),          // true => ask "pakka?" before saving
  confirmReasons: z.array(ConfirmReason),
  raw: z.string(),
  normalized: z.string().optional(),
  at: z.string().optional(),          // v1.1: ISO time the sentence was understood (the entry's timestamp)
  learned: z.array(LearnedUse).optional(),      // v1.2: trusted learned aliases/units/prices this parse used (card: "Sikh liya ✓")
  suggestions: z.array(LearnedUse).optional(),  // v1.2: learned once, not trusted yet: one-tap fixes shown on the card
  source: EntrySource.optional(),               // v1.3: voice, text (typed) or photo (bill scan); data layer -> transactions.source
});
export type Envelope = z.infer<typeof Envelope>;
