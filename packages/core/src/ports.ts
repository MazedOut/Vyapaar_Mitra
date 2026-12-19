// OWNER: Yash (packages/core). SHARED CONTRACT: only Yash edits this file. Others: read-only, request changes in requests/<name>.md.
// Interfaces between team members. Owned by Yash. Others implement or call these, never edit them.
import type { Envelope } from './schema';
import type { ShopMemory } from './memory';
import type { FieldCorrection, LearnedCorrection } from './learned';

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

/** v1.1: one owner correction, as stored in the `corrections` table (raw_text, wrong_json, fixed_json, layer). Built by learnFromCorrection(). */
export interface Correction {
  raw: string;                // what the owner said
  wrong: Envelope;            // what the parser understood
  fixed: Envelope;            // after the owner's fix
  layer: Envelope['layer'];
  learned: { kind: 'party' | 'item'; id: string; alias: string }[];  // aliases added to ShopMemory
}

/** v1.2: one field the owner fixed, with the sentence and both Envelopes (a row of `corrections`, counted). */
export interface CorrectionEvent extends FieldCorrection {
  raw: string;                // the full sentence
  wrong: Envelope;
  fixed: Envelope;
}
/** v1.2: a learned row plus the latest sentence and fixed Envelope (training export). */
export interface CorrectionRecord extends LearnedCorrection {
  raw: string;
  fixed?: Envelope | null;
}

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
  /** v1.1, optional: store a correction and persist its learned aliases (parties.aliases / items.aliases). */
  saveCorrection?(c: Correction): Promise<void>;
  /** v1.2, optional: count one field correction (identical field+phrase+value -> count + 1); returns the row. Per shop. */
  recordCorrection?(c: CorrectionEvent): Promise<LearnedCorrection>;
  /** v1.2, optional: this shop's learned rows with their latest sentence, for the training export. */
  listCorrections?(): Promise<CorrectionRecord[]>;
  /** v1.2, optional: undo one entry by id (a card fixed after it was saved). Marks it undone, never deletes. */
  undoById?(id: string): Promise<{ undoneId: string } | null>;
}

/** Implemented by Jaivin in packages/api-client (calls apps/api). */
export interface AgentPort {
  parseL3(text: string, memory: ShopMemory): Promise<Envelope>;
  advice(question: string, summary?: DaySummary): Promise<string>;
}
