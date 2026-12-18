// OWNER: Ananya (packages/data). Real DataPort on Supabase. Keep the DataPort signatures from packages/core/src/ports.ts (read-only).
import { createClient } from '@supabase/supabase-js';
import type { DataPort } from '@vyapaar/core';

export function createSupabaseData(url: string, anonKey: string, shopId: string): DataPort {
  const db = createClient(url, anonKey);
  const todo = (name: string) => () => Promise.reject(new Error(`TODO(Ananya): ${name} (shop ${shopId})`));
  void db;
  return {
    loadMemory: todo('loadMemory'),
    saveAction: todo('saveAction via rpc save_action(jsonb)'),
    undoLast: todo('undoLast'),
    balances: todo('balances from view party_balances'),
    balanceOf: todo('balanceOf'),
    ledger: todo('ledger'),
    todaySummary: todo('todaySummary'),
    khataToken: todo('khataToken'),
  };
}
