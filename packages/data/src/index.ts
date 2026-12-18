// OWNER: Ananya (packages/data). Public entry. apps/web calls getData() and never imports Supabase directly.
import type { DataPort } from '@vyapaar/core';
import { createMockData } from './mock';
import { createSupabaseData } from './supabase';

export { createMockData, createSupabaseData };

let instance: DataPort | undefined;
export function getData(env: { useMock: boolean; url?: string; anonKey?: string; shopId?: string }): DataPort {
  instance ??= env.useMock || !env.url ? createMockData() : createSupabaseData(env.url, env.anonKey!, env.shopId!);
  return instance;
}
