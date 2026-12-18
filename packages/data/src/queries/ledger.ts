// OWNER: Ananya (packages/data). ledger(partyId): last N transactions with splits
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LedgerEntry } from '@vyapaar/core';
import type { Database } from '../database.types';
import { mapLedgerEntry } from '../mappers';

export async function ledger(
  db: SupabaseClient<Database>,
  shopId: string,
  partyId: string,
  limit = 20,
): Promise<LedgerEntry[]> {
  const { data, error } = await db
    .from('ledger_entries')
    .select('*')
    .eq('shop_id', shopId)
    .eq('party_id', partyId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`ledger: ${error.message}`);
  return (data ?? []).map(mapLedgerEntry);
}

export async function recentTransactions(
  db: SupabaseClient<Database>,
  shopId: string,
  limit = 30,
) {
  const { data, error } = await db
    .from('ledger_entries')
    .select('*')
    .eq('shop_id', shopId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`recentTransactions: ${error.message}`);
  return data ?? [];
}
