// OWNER: Ananya (packages/data). loadMemory(), saveMemoryAlias(), saveCorrection().
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Correction, ShopMemory } from '@vyapaar/core';
import type { Database, Json } from '../database.types';
import { mapShopMemory } from '../mappers';

export async function loadMemory(db: SupabaseClient<Database>, shopId: string): Promise<ShopMemory> {
  const [shopRes, partiesRes, itemsRes] = await Promise.all([
    db.from('shops').select('*').eq('id', shopId).single(),
    db.from('parties').select('*').eq('shop_id', shopId).order('name'),
    db.from('items').select('*').eq('shop_id', shopId).eq('active', true).order('name'),
  ]);

  if (shopRes.error) throw new Error(`loadMemory(shop): ${shopRes.error.message}`);
  if (partiesRes.error) throw new Error(`loadMemory(parties): ${partiesRes.error.message}`);
  if (itemsRes.error) throw new Error(`loadMemory(items): ${itemsRes.error.message}`);

  return mapShopMemory(shopRes.data, partiesRes.data ?? [], itemsRes.data ?? []);
}

export async function saveMemoryAlias(
  db: SupabaseClient<Database>,
  shopId: string,
  kind: 'party' | 'item',
  entityId: string,
  alias: string,
): Promise<boolean> {
  const { data, error } = await db.rpc('save_memory_alias', {
    p_shop_id: shopId,
    p_kind: kind,
    p_entity_id: entityId,
    p_alias: alias,
  });
  if (error) throw new Error(`saveMemoryAlias: ${error.message}`);
  return Boolean(data);
}

export async function saveCorrection(
  db: SupabaseClient<Database>,
  shopId: string,
  correction: Correction,
): Promise<string> {
  const { data, error } = await db.rpc('save_correction', {
    p_shop_id: shopId,
    p_raw_text: correction.raw,
    p_wrong: correction.wrong as unknown as Json,
    p_fixed: correction.fixed as unknown as Json,
    p_layer: correction.layer,
    p_learned: correction.learned as unknown as Json,
  });
  if (error) throw new Error(`saveCorrection: ${error.message}`);
  return String(data);
}
