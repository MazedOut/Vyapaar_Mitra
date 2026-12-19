import type { SupabaseClient } from '@supabase/supabase-js';
import type { Customer, CustomerAccess, HistoryEntry } from '@vyapaar/core';
import { mapLedgerEntry } from './mappers';
import type { Database } from './database.types';

export function dbCustomers(db: SupabaseClient<Database>, shopId: string): CustomerAccess {
  // Migration 008 is newer than the generated database types.
  const access = db as unknown as SupabaseClient;
  async function archive(id: string, value: boolean) {
    const query = access.from('parties').update({ archived_at: value ? new Date().toISOString() : null })
      .eq('shop_id', shopId).eq('id', id).eq('type', 'customer');
    const { error } = await (value ? query.is('archived_at', null) : query);
    if (error) throw new Error('Archive failed');
  }
  return {
    async setupOwner(pin) {
      const { data, error } = await access.rpc('setup_shop_pin_once', { p_shop: shopId, p_pin: pin });
      if (error) throw new Error('Setup unavailable');
      return data === true;
    },
    async createParty(input) {
      const { data, error } = await access.rpc('create_shop_customer', {
        p_shop: shopId, p_name: input.name, p_phone: input.phone, p_limit: input.creditLimit ?? null,
      });
      if (error) throw new Error('Create failed');
      return data === null ? null : String(data);
    },
    archiveParty: id => archive(id, true),
    restoreParty: id => archive(id, false),
    async listParties(status) {
      const { data, error } = await access.rpc('shop_customer_list', { p_shop: shopId, p_status: status });
      if (error) throw new Error('Customer list unavailable');
      return (data ?? []) as Customer[];
    },
    async createInvite(id, hash, expiresAt) {
      const { error } = await access.from('customer_invites').insert({
        shop_id: shopId, party_id: id, code_hash: hash, expires_at: expiresAt,
      });
      if (error) throw new Error('Invite failed');
    },
    async verifyInvite(hash, consumeFor) {
      const table = access.from('customer_invites');
      const now = new Date().toISOString();
      const query = consumeFor ? table.update({ used_at: now }).eq('party_id', consumeFor).select('party_id')
        : table.select('party_id');
      const { data, error } = await query.eq('shop_id', shopId).eq('code_hash', hash)
        .is('used_at', null).gt('expires_at', now).maybeSingle();
      if (error) throw new Error('Invite unavailable');
      return data ? String(data.party_id) : undefined;
    },
    async customerHistory(id) {
      const rows: HistoryEntry[] = [];
      for (;;) {
        const { data, error } = await db.from('ledger_entries').select('*').eq('shop_id', shopId)
          .eq('party_id', id).order('created_at', { ascending: false }).order('id')
          .range(rows.length, rows.length + 499);
        if (error) throw new Error('Ledger unavailable');
        for (const row of data) rows.push({ ...mapLedgerEntry(row), rawText: row.raw_text ?? undefined,
          parsed_by: row.parsed_by ?? undefined, source: row.source ?? undefined });
        if (data.length < 500) return rows;
      }
    },
    async purchaseText(id, ids) {
      const result: Record<string,string> = {};
      for (let i=0; i<ids.length; i+=50) {
        const { data, error } = await db.from('transactions')
          .select('id,transaction_items(item_name,qty,unit)').eq('shop_id',shopId).eq('party_id',id)
          .in('id',ids.slice(i,i+50));
        if (error) throw new Error('Items unavailable');
        for (const row of data) result[row.id] = row.transaction_items
          .map(l => [l.item_name,l.qty,l.unit].join(' ')).join(', ');
      }
      return result;
    },
    async shopPhone() {
      const { data, error } = await db.from('shops').select('owner_phone').eq('id', shopId).single();
      if (error) throw new Error('Shop unavailable');
      return data.owner_phone ?? undefined;
    },
  };
}
