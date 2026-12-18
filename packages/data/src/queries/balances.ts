// OWNER: Ananya (packages/data). balances(), balanceOf(), getCustomerBalance(), khataToken(), getKhataByToken()
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PartyBalance } from '@vyapaar/core';
import type { Database } from '../database.types';
import { mapLedgerEntry, mapPartyBalance } from '../mappers';

export async function balances(
  db: SupabaseClient<Database>,
  shopId: string,
  type?: 'customer' | 'supplier',
): Promise<PartyBalance[]> {
  let q = db.from('party_balances').select('*').eq('shop_id', shopId).order('balance', { ascending: false });
  if (type) q = q.eq('type', type);
  const { data, error } = await q;
  if (error) throw new Error(`balances: ${error.message}`);
  return (data ?? []).map(mapPartyBalance);
}

export async function balanceOf(
  db: SupabaseClient<Database>,
  shopId: string,
  partyId: string,
): Promise<PartyBalance> {
  const { data, error } = await db
    .from('party_balances')
    .select('*')
    .eq('shop_id', shopId)
    .eq('id', partyId)
    .single();
  if (error) throw new Error(`balanceOf: ${error.message}`);
  return mapPartyBalance(data);
}

/** Lookup by party UUID or by name/alias (e.g. "Ramesh" or "Ramesh Patel"). */
export async function getCustomerBalance(
  db: SupabaseClient<Database>,
  shopId: string,
  partyIdOrName: string,
): Promise<PartyBalance> {
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partyIdOrName);
  if (uuidLike) return balanceOf(db, shopId, partyIdOrName);

  const needle = partyIdOrName.trim().toLowerCase();
  const { data: parties, error } = await db
    .from('parties')
    .select('id, name, aliases')
    .eq('shop_id', shopId);
  if (error) throw new Error(`getCustomerBalance: ${error.message}`);

  const match = (parties ?? []).find(
    p => p.name.toLowerCase() === needle
      || p.name.toLowerCase().includes(needle)
      || (p.aliases ?? []).some(a => a.toLowerCase() === needle),
  );
  if (!match) throw new Error(`Party not found: ${partyIdOrName}`);
  return balanceOf(db, shopId, match.id);
}

export async function khataToken(
  db: SupabaseClient<Database>,
  shopId: string,
  partyId: string,
): Promise<string> {
  const { data, error } = await db
    .from('parties')
    .select('khata_token')
    .eq('shop_id', shopId)
    .eq('id', partyId)
    .single();
  if (error) throw new Error(`khataToken: ${error.message}`);
  return data.khata_token;
}

export async function getKhataByToken(db: SupabaseClient<Database>, token: string) {
  const { data: party, error: pErr } = await db
    .from('party_balances')
    .select('*')
    .eq('khata_token', token)
    .single();
  if (pErr || !party) throw new Error(`getKhataByToken(party): ${pErr?.message ?? 'not found'}`);

  const [shopRes, entriesRes] = await Promise.all([
    db.from('shops').select('id, name, upi_id, owner_phone').eq('id', party.shop_id!).single(),
    db.from('ledger_entries').select('*').eq('party_id', party.id!).order('created_at', { ascending: false }).limit(20),
  ]);
  if (shopRes.error) throw new Error(`getKhataByToken(shop): ${shopRes.error.message}`);
  if (entriesRes.error) throw new Error(`getKhataByToken(ledger): ${entriesRes.error.message}`);

  return {
    shop: shopRes.data,
    party: mapPartyBalance(party),
    entries: (entriesRes.data ?? []).map(mapLedgerEntry),
  };
}
