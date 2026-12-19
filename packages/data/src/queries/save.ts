// OWNER: Ananya (packages/data). Atomic writes via RPCs: save_action, undo_last, undo_by_id, receive_supplier_order, reminders.
import type { SupabaseClient } from '@supabase/supabase-js';
import { cardText, type Envelope, type ItemRef, type LineItem, type PartyRef, type Split } from '@vyapaar/core';
import type { Database, Json } from '../database.types';

export interface SaveResult {
  id: string;
  savedAt: string;
  partyId?: string;
}

export async function saveAction(
  db: SupabaseClient<Database>,
  shopId: string,
  env: Envelope,
  source: 'voice' | 'text' | 'photo' = 'voice',
): Promise<SaveResult> {
  // v1.3: the envelope's own source (typed = 'text', bill = 'photo') wins; `source` is the fallback
  const payload = {
    ...env,
    source: env.source ?? source,
    cardText: cardText(env),
  };

  const { data, error } = await db.rpc('save_action', {
    p_shop_id: shopId,
    p_envelope: payload as unknown as Json,
  });
  if (error) throw new Error(`saveAction: ${error.message}`);

  const out = (data ?? {}) as { id?: string; savedAt?: string; partyId?: string };
  return {
    id: String(out.id ?? ''),
    savedAt: String(out.savedAt ?? new Date().toISOString()),
    partyId: out.partyId ? String(out.partyId) : undefined,
  };
}

export async function undoLast(
  db: SupabaseClient<Database>,
  shopId: string,
): Promise<{ undoneId: string } | null> {
  const { data, error } = await db.rpc('undo_last', { p_shop_id: shopId });
  if (error) throw new Error(`undoLast: ${error.message}`);
  return data ? { undoneId: String(data) } : null;
}

export async function undoById(
  db: SupabaseClient<Database>,
  shopId: string,
  txId: string,
): Promise<{ undoneId: string } | null> {
  const { data, error } = await db.rpc('undo_by_id', { p_shop_id: shopId, p_tx_id: txId });
  if (error) throw new Error(`undoById: ${error.message}`);
  return data ? { undoneId: String(data) } : null;
}

function wrapAction(action: Envelope['action'], raw: string): Envelope {
  const now = new Date().toISOString();
  return {
    action,
    confidence: 1,
    layer: 'L1',
    route: 'card',
    needsConfirm: false,
    confirmReasons: [],
    raw,
    at: now,
  };
}

export function addCreditSale(
  db: SupabaseClient<Database>,
  shopId: string,
  input: { party?: PartyRef; items: LineItem[]; total: number; splits?: Split[]; raw?: string },
) {
  const splits = input.splits?.length ? input.splits : [{ method: 'udhaar' as const, amount: input.total }];
  return saveAction(db, shopId, wrapAction({ intent: 'sale', party: input.party, items: input.items, total: input.total, splits }, input.raw ?? ''));
}

export function recordSplitPayment(
  db: SupabaseClient<Database>,
  shopId: string,
  input: {
    kind: 'sale' | 'payment_in' | 'payment_out';
    party?: PartyRef;
    items?: LineItem[];
    total: number;
    splits: Split[];
    raw?: string;
  },
) {
  const action: Envelope['action'] = input.kind === 'sale'
    ? { intent: 'sale', party: input.party, items: input.items ?? [], total: input.total, splits: input.splits }
    : input.kind === 'payment_in'
      ? { intent: 'payment_in', party: input.party!, amount: input.total, splits: input.splits }
      : { intent: 'payment_out', party: input.party!, amount: input.total, splits: input.splits };
  return saveAction(db, shopId, wrapAction(action, input.raw ?? ''));
}

export function recordPaymentReceived(
  db: SupabaseClient<Database>,
  shopId: string,
  input: { party: PartyRef; amount: number; splits?: Split[]; raw?: string },
) {
  const splits = input.splits?.length ? input.splits : [{ method: 'cash' as const, amount: input.amount }];
  return saveAction(db, shopId, wrapAction({ intent: 'payment_in', party: input.party, amount: input.amount, splits }, input.raw ?? ''));
}

export function recordSupplierPayment(
  db: SupabaseClient<Database>,
  shopId: string,
  input: { party: PartyRef; amount: number; splits?: Split[]; raw?: string },
) {
  const splits = input.splits?.length ? input.splits : [{ method: 'cash' as const, amount: input.amount }];
  return saveAction(db, shopId, wrapAction({ intent: 'payment_out', party: input.party, amount: input.amount, splits }, input.raw ?? ''));
}

export function recordPurchase(
  db: SupabaseClient<Database>,
  shopId: string,
  input: {
    party: PartyRef;
    items: LineItem[];
    total: number;
    raw?: string;
    source?: 'voice' | 'text' | 'photo';
    layer?: Envelope['layer'];
    at?: string;
  },
) {
  const env = wrapAction({ intent: 'purchase', party: input.party, items: input.items, total: input.total }, input.raw ?? '');
  return saveAction(
    db,
    shopId,
    {
      ...env,
      layer: input.layer ?? (input.source === 'photo' ? 'L3' : 'L1'),
      at: input.at ?? env.at,
      source: input.source ?? 'voice',
    },
    input.source ?? 'voice',
  );
}

export function markKhatam(
  db: SupabaseClient<Database>,
  shopId: string,
  item: ItemRef,
  raw = `${item.name} khatam`,
) {
  return saveAction(db, shopId, wrapAction({ intent: 'stock_signal', item }, raw));
}

export function updatePrice(
  db: SupabaseClient<Database>,
  shopId: string,
  item: ItemRef,
  price: number,
  unit: string,
  raw = `${item.name} ${price}/${unit}`,
) {
  return saveAction(db, shopId, wrapAction({ intent: 'price_set', item, price, unit }, raw));
}

export function createSupplierOrder(
  db: SupabaseClient<Database>,
  shopId: string,
  party: PartyRef,
  items: LineItem[],
  raw = `Order to ${party.name}`,
) {
  return saveAction(db, shopId, wrapAction({ intent: 'order_draft', party, items }, raw));
}

export async function receiveSupplierOrder(
  db: SupabaseClient<Database>,
  shopId: string,
  orderId: string,
  billTotal?: number,
): Promise<string | null> {
  const { data, error } = await db.rpc('receive_supplier_order', {
    p_shop_id: shopId,
    p_order_id: orderId,
    p_bill_total: billTotal ?? undefined,
  });
  if (error) throw new Error(`receiveSupplierOrder: ${error.message}`);
  return data ? String(data) : null;
}

export async function recordReminder(
  db: SupabaseClient<Database>,
  shopId: string,
  partyId: string,
  amount: number,
  channel: 'whatsapp' | 'sms' | 'khata_link' = 'whatsapp',
): Promise<string> {
  const { data, error } = await db
    .from('reminders')
    .insert({ shop_id: shopId, party_id: partyId, amount, channel, status: 'sent' })
    .select('id')
    .single();
  if (error) throw new Error(`recordReminder: ${error.message}`);
  return data.id;
}
