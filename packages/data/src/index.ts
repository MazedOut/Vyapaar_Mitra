// OWNER: Ananya (packages/data). Public entry. apps/web and apps/api call getData() / helpers and never write raw SQL.
import type { DataPort } from '@vyapaar/core';
import { createMockData } from './mock';
import { createSupabaseClient, createSupabaseData, type SupabaseDataPort } from './supabase';

export { createMockData, createSupabaseClient, createSupabaseData };
export type { SupabaseDataPort };
export type { Database, Json } from './database.types';

export * from './mappers';
export * from './queries/memory';
export * from './queries/balances';
export * from './queries/ledger';
export * from './queries/summary';
export * from './queries/save';
export { Migration006Missing, isMissing } from './queries/v13';

let instance: DataPort | undefined;
export function getData(env: { useMock: boolean; url?: string; anonKey?: string; shopId?: string }): DataPort {
  instance ??= env.useMock || !env.url ? createMockData() : createSupabaseData(env.url, env.anonKey!, env.shopId!);
  return instance;
}
