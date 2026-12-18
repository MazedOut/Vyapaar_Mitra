// OWNER: Ananya (packages/data). todaySummary(), reorderCycleStats, supplierPriceComparison, monthlyAnalytics
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DaySummary } from '@vyapaar/core';
import type { Database } from '../database.types';
import { mapDaySummary } from '../mappers';

export function istDateString(date = new Date()): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export async function todaySummary(
  db: SupabaseClient<Database>,
  shopId: string,
  dateIst = istDateString(),
): Promise<DaySummary> {
  const { data, error } = await db
    .from('day_summary')
    .select('*')
    .eq('shop_id', shopId)
    .eq('summary_date', dateIst)
    .maybeSingle();

  if (error) throw new Error(`todaySummary: ${error.message}`);
  return mapDaySummary(data, dateIst);
}

export const dailySummary = todaySummary;

export async function getReorderCycleStats(db: SupabaseClient<Database>, shopId: string) {
  const { data, error } = await db
    .from('reorder_cycle_stats')
    .select('*')
    .eq('shop_id', shopId)
    .order('needs_reorder', { ascending: false })
    .order('item_name');
  if (error) throw new Error(`getReorderCycleStats: ${error.message}`);
  return data ?? [];
}

export async function getSupplierPriceComparison(
  db: SupabaseClient<Database>,
  shopId: string,
  itemId?: string,
) {
  let q = db
    .from('supplier_price_comparison')
    .select('*')
    .eq('shop_id', shopId)
    .order('item_name')
    .order('buy_price');
  if (itemId) q = q.eq('item_id', itemId);
  const { data, error } = await q;
  if (error) throw new Error(`getSupplierPriceComparison: ${error.message}`);
  return data ?? [];
}

export async function getMonthlyAnalytics(db: SupabaseClient<Database>, shopId: string) {
  const { data, error } = await db
    .from('monthly_analytics')
    .select('*')
    .eq('shop_id', shopId)
    .order('month_start', { ascending: false });
  if (error) throw new Error(`getMonthlyAnalytics: ${error.message}`);
  return data ?? [];
}
