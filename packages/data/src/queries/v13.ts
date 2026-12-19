// OWNER: Ananya (packages/data). v1.3 DataPort methods (smart reorder, reminders, credit limit, orders, standing
// orders, settings, owner PIN). Written by Yash's agent for the reorder/reminders task (19 Dec 2026), logged in
// docs/qa/BUGS.md section 8. Tables/functions from supabase/migrations/006_reorder_undo_settings.sql are optional: before
// 006 runs, the calls that need it throw Migration006Missing and apps/api keeps that data in server memory.
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ItemActivity, KhatamSignal, OrderLine, PinResult, PurchaseRecord, ReminderLog, ShopSettings, StandingOrder, SupplierOrder,
} from '@vyapaar/core';
import type { Database } from '../database.types';

type Db = SupabaseClient<Database>;
// 006 objects are not in the generated types yet: query them untyped
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const raw = (db: Db) => db as unknown as SupabaseClient<any>;

/** Thrown when migration 006_reorder_undo_settings.sql has not been run on this database yet. */
export class Migration006Missing extends Error {
  readonly code = 'MIGRATION_006_MISSING';
  constructor(detail: string) {
    super(`Needs supabase/migrations/006_reorder_undo_settings.sql (${detail})`);
  }
}
// undefined column / table / function (Postgres and PostgREST codes)
export const isMissing = (e: { code?: string; message?: string } | null) =>
  !!e && (['42703', '42883', '42P01', 'PGRST202', 'PGRST204', 'PGRST205'].includes(e.code ?? '') || /does not exist|could not find/i.test(e.message ?? ''));

const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));

/** Active purchases since `sinceIso`, with their line items. */
export async function purchases(db: Db, shopId: string, sinceIso: string): Promise<PurchaseRecord[]> {
  const { data, error } = await raw(db)
    .from('transactions')
    .select('id, created_at, party_id, total, parties(name), transaction_items(item_id, item_name, qty, unit, unit_price, amount)')
    .eq('shop_id', shopId).eq('kind', 'purchase').eq('status', 'active').gte('created_at', sinceIso)
    .order('created_at', { ascending: true });
  if (error) throw new Error(`purchases: ${error.message}`);
  return (data ?? []).map((t: any) => ({
    id: t.id,
    at: t.created_at,
    supplierId: t.party_id ?? undefined,
    supplierName: t.parties?.name ?? undefined,
    total: Number(t.total ?? 0),
    lines: (t.transaction_items ?? []).map((l: any) => ({
      itemId: l.item_id ?? undefined, name: l.item_name, qty: Number(l.qty), unit: l.unit,
      unitPrice: num(l.unit_price), amount: num(l.amount),
    })),
  }));
}

/** The latest "khatam" per item (items.last_khatam_at; undo puts it back). */
export async function khatamSignals(db: Db, shopId: string): Promise<KhatamSignal[]> {
  const { data, error } = await db.from('items').select('id, last_khatam_at').eq('shop_id', shopId).not('last_khatam_at', 'is', null);
  if (error) throw new Error(`khatamSignals: ${error.message}`);
  return (data ?? []).map(r => ({ itemId: r.id, at: r.last_khatam_at as string }));
}

/** Undo one "khatam". With 006: undo_stock_event. Before 006: put items.last_khatam_at back to the khatam before it. */
export async function undoStockSignal(db: Db, shopId: string, id: string): Promise<boolean> {
  const { data, error } = await raw(db).rpc('undo_stock_event', { p_shop_id: shopId, p_id: id });
  if (!error) return Boolean(data);
  if (!isMissing(error)) throw new Error(`undoStockSignal: ${error.message}`);
  const ev = await db.from('stock_events').select('item_id, at').eq('shop_id', shopId).eq('id', id).maybeSingle();
  if (ev.error || !ev.data) return false;
  const prev = await db.from('stock_events').select('at').eq('shop_id', shopId).eq('item_id', ev.data.item_id)
    .eq('kind', 'khatam').lt('at', ev.data.at).order('at', { ascending: false }).limit(1);
  const upd = await db.from('items').update({ last_khatam_at: prev.data?.[0]?.at ?? null }).eq('shop_id', shopId).eq('id', ev.data.item_id);
  if (upd.error) throw new Error(`undoStockSignal: ${upd.error.message}`);
  return true;
}

/** Undo one rate change. With 006: undo_price. Before 006: write the previous selling rate back on the item. */
export async function undoPriceSet(db: Db, shopId: string, id: string, itemId?: string, previousPrice?: number): Promise<boolean> {
  const { data, error } = await raw(db).rpc('undo_price', { p_shop_id: shopId, p_id: id });
  if (!error) return Boolean(data);
  if (!isMissing(error)) throw new Error(`undoPriceSet: ${error.message}`);
  if (!itemId) return false;
  const upd = await db.from('items').update({ sell_price: previousPrice ?? null }).eq('shop_id', shopId).eq('id', itemId);
  if (upd.error) throw new Error(`undoPriceSet: ${upd.error.message}`);
  return true;
}

/** Per item: created, last sold/bought/"khatam" (sales from the last 60 days), active flag. */
export async function itemActivity(db: Db, shopId: string): Promise<ItemActivity[]> {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [items, sold] = await Promise.all([
    db.from('items').select('id, name, created_at, active, last_bought_at, last_khatam_at').eq('shop_id', shopId),
    raw(db).from('transaction_items').select('item_id, created_at, transactions!inner(status, kind)')
      .eq('shop_id', shopId).gte('created_at', since).eq('transactions.status', 'active'),
  ]);
  if (items.error) throw new Error(`itemActivity: ${items.error.message}`);
  const lastSale = new Map<string, string>();
  for (const r of (sold.data ?? []) as { item_id: string | null; created_at: string }[]) {
    if (r.item_id && (lastSale.get(r.item_id) ?? '') < r.created_at) lastSale.set(r.item_id, r.created_at);
  }
  return (items.data ?? []).map(i => {
    const used = [lastSale.get(i.id), i.last_bought_at, i.last_khatam_at].filter((x): x is string => !!x).sort().at(-1);
    return { id: i.id, name: i.name, createdAt: i.created_at, lastUsedAt: used, active: i.active };
  });
}

export async function setItemActive(db: Db, shopId: string, itemId: string, active: boolean): Promise<void> {
  const { error } = await db.from('items').update({ active }).eq('shop_id', shopId).eq('id', itemId);
  if (error) throw new Error(`setItemActive: ${error.message}`);
}

export async function reminders(db: Db, shopId: string, sinceIso: string): Promise<ReminderLog[]> {
  const { data, error } = await db.from('reminders').select('id, party_id, amount, sent_at, status')
    .eq('shop_id', shopId).gte('sent_at', sinceIso).order('sent_at', { ascending: false });
  if (error) throw new Error(`reminders: ${error.message}`);
  return (data ?? []).map(r => ({ id: r.id, partyId: r.party_id, amount: Number(r.amount), at: r.sent_at, status: r.status as ReminderLog['status'] }));
}

export async function logReminder(db: Db, shopId: string, partyId: string, amount: number): Promise<string> {
  const { data, error } = await db.from('reminders')
    .insert({ shop_id: shopId, party_id: partyId, amount, channel: 'whatsapp', status: 'sent' }).select('id').single();
  if (error) throw new Error(`logReminder: ${error.message}`);
  return data.id;
}

export async function dismissReminder(db: Db, shopId: string, id: string): Promise<void> {
  const { error } = await db.from('reminders').update({ status: 'dismissed' }).eq('shop_id', shopId).eq('id', id);
  if (error) throw new Error(`dismissReminder: ${error.message}`);
}

export async function orders(db: Db, shopId: string, status?: SupplierOrder['status'][]): Promise<SupplierOrder[]> {
  let q = raw(db).from('orders')
    .select('id, supplier_id, status, created_at, parties(name), order_items(item_id, item_name, qty, unit, last_price)')
    .eq('shop_id', shopId).order('created_at', { ascending: false }).limit(50);
  if (status?.length) q = q.in('status', status);
  const { data, error } = await q;
  if (error) throw new Error(`orders: ${error.message}`);
  return (data ?? []).map((o: any) => ({
    id: o.id, supplierId: o.supplier_id, supplierName: o.parties?.name ?? undefined, status: o.status, at: o.created_at,
    lines: (o.order_items ?? []).map((l: any): OrderLine => ({ itemId: l.item_id ?? undefined, name: l.item_name, qty: Number(l.qty), unit: l.unit, lastPrice: num(l.last_price) })),
  }));
}

export async function setOrderStatus(db: Db, shopId: string, orderId: string, status: SupplierOrder['status']): Promise<void> {
  const patch: Record<string, unknown> = { status };
  if (status === 'received' || status === 'partial') patch.received_at = new Date().toISOString();
  if (status === 'sent') patch.sent_at = new Date().toISOString();
  const { error } = await raw(db).from('orders').update(patch).eq('shop_id', shopId).eq('id', orderId);
  if (error) throw new Error(`setOrderStatus: ${error.message}`);
}

export async function setCreditLimit(db: Db, shopId: string, partyId: string, limit: number | null): Promise<void> {
  const { error } = await db.from('parties').update({ credit_limit: limit }).eq('shop_id', shopId).eq('id', partyId);
  if (error) throw new Error(`setCreditLimit: ${error.message}`);
}

const toStanding = (r: any): StandingOrder => ({
  id: r.id, itemId: r.item_id, itemName: r.items?.name ?? undefined, qty: Number(r.qty), unit: r.unit,
  supplierId: r.supplier_id ?? undefined, supplierName: r.parties?.name ?? undefined, everyDays: r.every_days,
  active: r.active, lastOrderedAt: r.last_ordered_at ?? undefined,
});

export async function standingOrders(db: Db, shopId: string): Promise<StandingOrder[]> {
  const { data, error } = await raw(db).from('standing_orders')
    .select('id, item_id, qty, unit, supplier_id, every_days, active, last_ordered_at, items(name), parties(name)')
    .eq('shop_id', shopId).order('created_at');
  if (isMissing(error)) throw new Migration006Missing(error!.message);
  if (error) throw new Error(`standingOrders: ${error.message}`);
  return (data ?? []).map(toStanding);
}

export async function saveStandingOrder(db: Db, shopId: string, s: Omit<StandingOrder, 'id'> & { id?: string }): Promise<StandingOrder> {
  const row = {
    shop_id: shopId, item_id: s.itemId, qty: s.qty, unit: s.unit, supplier_id: s.supplierId ?? null,
    every_days: s.everyDays, active: s.active, last_ordered_at: s.lastOrderedAt ?? null,
  };
  const q = s.id ? raw(db).from('standing_orders').update(row).eq('shop_id', shopId).eq('id', s.id) : raw(db).from('standing_orders').insert(row);
  const { data, error } = await q.select('id, item_id, qty, unit, supplier_id, every_days, active, last_ordered_at, items(name), parties(name)').single();
  if (isMissing(error)) throw new Migration006Missing(error!.message);
  if (error) throw new Error(`saveStandingOrder: ${error.message}`);
  return toStanding(data);
}

export async function settings(db: Db, shopId: string): Promise<ShopSettings> {
  const { data, error } = await raw(db).rpc('get_shop_settings', { p_shop_id: shopId });
  if (isMissing(error)) throw new Migration006Missing(error!.message);
  if (error) throw new Error(`settings: ${error.message}`);
  const s = (data ?? {}) as { upiId?: string | null; employeeMode?: boolean; hasPin?: boolean };
  return { upiId: s.upiId ?? undefined, employeeMode: Boolean(s.employeeMode), hasPin: Boolean(s.hasPin), persisted: true };
}

export async function saveSettings(db: Db, shopId: string, s: { upiId?: string; employeeMode?: boolean; pin?: string }): Promise<PinResult> {
  const { data, error } = await raw(db).rpc('save_shop_settings', {
    p_shop_id: shopId, p_upi_id: s.upiId ?? null, p_employee_mode: s.employeeMode ?? null, p_pin: s.pin ?? null,
  });
  if (isMissing(error)) throw new Migration006Missing(error!.message);
  if (error) throw new Error(`saveSettings: ${error.message}`);
  return String(data) as PinResult;
}

export async function setOwnerPin(db: Db, shopId: string, oldPin: string | undefined, newPin: string): Promise<PinResult | 'bad_pin'> {
  const { data, error } = await raw(db).rpc('set_owner_pin', { p_shop_id: shopId, p_old_pin: oldPin ?? null, p_new_pin: newPin });
  if (isMissing(error)) throw new Migration006Missing(error!.message);
  if (error) throw new Error(`setOwnerPin: ${error.message}`);
  return String(data) as PinResult | 'bad_pin';
}

export async function checkOwnerPin(db: Db, shopId: string, pin: string): Promise<PinResult | 'no_pin'> {
  const { data, error } = await raw(db).rpc('check_owner_pin', { p_shop_id: shopId, p_pin: pin });
  if (isMissing(error)) throw new Migration006Missing(error!.message);
  if (error) throw new Error(`checkOwnerPin: ${error.message}`);
  return String(data) as PinResult | 'no_pin';
}
