// OWNER: Yash (packages/core). SHARED CONTRACT: only Yash edits this file. Others: read-only, request changes in requests/<name>.md.
// Interfaces between team members. Owned by Yash. Others implement or call these, never edit them.
import type { Envelope } from './schema';
import type { ShopMemory } from './memory';

export interface LedgerEntry {
  id: string;
  at: string;                 // ISO time
  kind: 'sale' | 'payment_in' | 'purchase' | 'payment_out';
  total: number;
  splits: { method: 'upi' | 'cash' | 'card' | 'udhaar'; amount: number }[];
  text: string;               // card text shown in the ledger
  status: 'active' | 'undone';
}
export interface PartyBalance { id: string; name: string; type: 'customer' | 'supplier'; phone?: string; balance: number; oldestDue?: string }
export interface DaySummary { date: string; total: number; upi: number; cash: number; card: number; udhaarGiven: number; udhaarBack: number; entries: number }

/** Implemented by Ananya in packages/data (Supabase) and packages/data/src/mock.ts (in memory). */
export interface DataPort {
  loadMemory(): Promise<ShopMemory>;
  saveAction(env: Envelope): Promise<{ id: string; savedAt: string }>;
  undoLast(): Promise<{ undoneId: string } | null>;
  balances(type?: 'customer' | 'supplier'): Promise<PartyBalance[]>;
  balanceOf(partyId: string): Promise<PartyBalance>;
  ledger(partyId: string, limit?: number): Promise<LedgerEntry[]>;
  todaySummary(): Promise<DaySummary>;
  khataToken(partyId: string): Promise<string>;
}

/** Implemented by Hardik in packages/api-client (calls apps/api). */
export interface AgentPort {
  parseL3(text: string, memory: ShopMemory): Promise<Envelope>;
  advice(question: string, summary?: DaySummary): Promise<string>;
}
