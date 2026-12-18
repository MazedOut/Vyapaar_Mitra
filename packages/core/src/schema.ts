// OWNER: Yash (packages/core). SHARED CONTRACT: only Yash edits this file. Others: read-only, request changes in requests/<name>.md.
// The contract shared by every AI layer (L1 parser, L2 Gemma, L3 Gemini), the app and the backend.
// Any layer that understands a sentence must return an Envelope that passes EnvelopeSchema.
import { z } from 'zod';

export const PayMethod = z.enum(['upi', 'cash', 'card', 'udhaar']);
export type PayMethod = z.infer<typeof PayMethod>;

export const Split = z.object({ method: PayMethod, amount: z.number().nonnegative() });
export type Split = z.infer<typeof Split>;

export const PartyRef = z.object({
  id: z.string().optional(),          // undefined when isNew
  name: z.string(),
  type: z.enum(['customer', 'supplier']).optional(),
  isNew: z.boolean().optional(),
  score: z.number().optional(),       // fuzzy match quality 0..1 (1 = exact)
});
export type PartyRef = z.infer<typeof PartyRef>;

export const ItemRef = z.object({
  id: z.string().optional(),
  name: z.string(),
  isNew: z.boolean().optional(),
  score: z.number().optional(),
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
]);
export type Action = z.infer<typeof Action>;
export type Intent = Action['intent'];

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
});
export type Envelope = z.infer<typeof Envelope>;
