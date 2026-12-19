// OWNER: Ananya (packages/data). loadMemory(), saveMemoryAlias(), saveCorrection().
// v1.2 (learning task, written by Yash's agent, logged in docs/qa/BUGS.md): learned rows in loadMemory(),
// recordCorrection(), listCorrections(). They need supabase/migrations/005_learning.sql.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Correction, CorrectionEvent, CorrectionRecord, Envelope, LearnedCorrection, LearnField, ShopMemory } from '@vyapaar/core';
import type { Database, Json } from '../database.types';
import { mapShopMemory } from '../mappers';

export async function loadMemory(db: SupabaseClient<Database>, shopId: string): Promise<ShopMemory> {
  const [shopRes, partiesRes, itemsRes] = await Promise.all([
    db.from('shops').select('*').eq('id', shopId).single(),
    db.from('parties').select('*').eq('shop_id', shopId).order('name'),
    // v1.3: inactive items (unused 45 days) are still understood; they only get no reorder nudges
    db.from('items').select('*').eq('shop_id', shopId).order('name'),
  ]);

  if (shopRes.error) throw new Error(`loadMemory(shop): ${shopRes.error.message}`);
  if (partiesRes.error) throw new Error(`loadMemory(parties): ${partiesRes.error.message}`);
  if (itemsRes.error) throw new Error(`loadMemory(items): ${itemsRes.error.message}`);

  const memory = mapShopMemory(shopRes.data, partiesRes.data ?? [], itemsRes.data ?? []);
  const learned = await loadLearned(db, shopId);
  if (learned) memory.learned = learned;
  return memory;
}

/** Thrown when migration 005_learning.sql has not been run on this database yet. */
export class LearningMigrationMissing extends Error {
  readonly code = 'MIGRATION_005_MISSING';
  constructor(detail: string) {
    super(`Learning needs supabase/migrations/005_learning.sql (${detail})`);
  }
}
// undefined column / unknown function (Postgres and PostgREST codes)
const missing = (e: { code?: string } | null) => !!e && ['42703', '42883', 'PGRST202', 'PGRST204'].includes(e.code ?? '');

const LEARNED_COLUMNS = 'field, raw_phrase, corrected_value, wrong_value, count, last_used';
type LearnedRow = { field: string | null; raw_phrase: string | null; corrected_value: string | null; wrong_value: string | null; count: number; last_used: string };
const toLearned = (r: LearnedRow): LearnedCorrection => ({
  field: r.field as LearnField,
  phrase: r.raw_phrase ?? '',
  value: r.corrected_value ?? '',
  ...(r.wrong_value ? { wrongValue: r.wrong_value } : {}),
  count: r.count,
  lastUsed: r.last_used,
});

/** This shop's learned rows; undefined (not an error) before migration 005, so the app still loads. */
export async function loadLearned(db: SupabaseClient<Database>, shopId: string): Promise<LearnedCorrection[] | undefined> {
  const { data, error } = await db.from('corrections').select(LEARNED_COLUMNS).eq('shop_id', shopId).not('field', 'is', null).order('last_used');
  if (missing(error)) return undefined;
  if (error) throw new Error(`loadMemory(corrections): ${error.message}`);
  return (data as LearnedRow[]).map(toLearned);
}

/** Counts one field correction (identical field + phrase + value -> count + 1). Per shop via RLS. */
export async function recordCorrection(db: SupabaseClient<Database>, shopId: string, c: CorrectionEvent): Promise<LearnedCorrection> {
  const { data, error } = await db.rpc('record_correction', {
    p_shop_id: shopId,
    p_raw_text: c.raw,
    p_raw_phrase: c.phrase,
    p_field: c.field,
    p_wrong_value: c.wrongValue ?? null,
    p_corrected_value: c.value,
    p_wrong: c.wrong as unknown as Json,
    p_fixed: c.fixed as unknown as Json,
    p_layer: c.wrong.layer,
  });
  if (missing(error)) throw new LearningMigrationMissing(error!.message);
  if (error) throw new Error(`recordCorrection: ${error.message}`);
  return {
    field: c.field,
    phrase: c.phrase.trim().toLowerCase(),
    value: c.value,
    ...(c.wrongValue ? { wrongValue: c.wrongValue } : {}),
    count: Number(data),
    lastUsed: new Date().toISOString(),
  };
}

/** Learned rows with their latest sentence and fixed Envelope (training export). */
export async function listCorrections(db: SupabaseClient<Database>, shopId: string): Promise<CorrectionRecord[]> {
  const { data, error } = await db.from('corrections').select(`${LEARNED_COLUMNS}, raw_text, fixed_json`).eq('shop_id', shopId).not('field', 'is', null).order('last_used');
  if (missing(error)) throw new LearningMigrationMissing(error!.message);
  if (error) throw new Error(`listCorrections: ${error.message}`);
  return (data as (LearnedRow & { raw_text: string; fixed_json: unknown })[]).map(r => ({
    ...toLearned(r),
    raw: r.raw_text,
    fixed: (r.fixed_json ?? null) as Envelope | null,
  }));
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
