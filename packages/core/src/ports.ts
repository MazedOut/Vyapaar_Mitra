// OWNER: Yash (packages/core). SHARED CONTRACT: only Yash edits this file. Others: read-only, request changes in requests/<name>.md.
// Interfaces between team members. Owned by Yash. Others implement or call these, never edit them.
import type { Envelope } from './schema';
import type { ShopMemory } from './memory';
import type { CustomerAccess } from './customer-access';
import type { FieldCorrection, LearnedCorrection } from './learned';
import type { KhatamSignal, OrderLine, PurchaseRecord, StandingOrder } from './reorder';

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
export interface DataPort extends CustomerAccess {}
export interface DataPort {
  ownerLockout?(): Promise<{ tries: number; lockedUntil: number }>;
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

  // ---- v1.3, all optional (smart reorder, reminders, credit limit, settings). Undo never deletes. ----
  /** Active purchases since `sinceIso`, with line items (reorder rhythm, price comparison, "kitna kharida?"). */
  purchases?(sinceIso: string): Promise<PurchaseRecord[]>;
  /** The latest "khatam" per item (active ones only). */
  khatamSignals?(): Promise<KhatamSignal[]>;
  /** Undo one "khatam" (its id from saveAction). */
  undoStockSignal?(id: string): Promise<boolean>;
  /** Undo one rate change (its id from saveAction). previousPrice is used where the database cannot restore it. */
  undoPriceSet?(id: string, itemId?: string, previousPrice?: number): Promise<boolean>;
  /** Per item: when it was added, last sold / bought / "khatam", and whether it is active (45-day rule). */
  itemActivity?(): Promise<ItemActivity[]>;
  setItemActive?(itemId: string, active: boolean): Promise<void>;
  /** Reminders sent since `sinceIso` (the 3-day throttle), newest first. */
  reminders?(sinceIso: string): Promise<ReminderLog[]>;
  logReminder?(partyId: string, amount: number): Promise<string>;
  /** Undo a logged reminder (status dismissed: it no longer counts for the throttle). */
  dismissReminder?(id: string): Promise<void>;
  /** Supplier orders (status filter optional), newest first, with lines. */
  orders?(status?: SupplierOrder['status'][]): Promise<SupplierOrder[]>;
  setOrderStatus?(orderId: string, status: SupplierOrder['status']): Promise<void>;
  /** Credit limit for a customer; null = no limit. */
  setCreditLimit?(partyId: string, limit: number | null): Promise<void>;
  standingOrders?(): Promise<StandingOrder[]>;
  saveStandingOrder?(s: Omit<StandingOrder, 'id'> & { id?: string }): Promise<StandingOrder>;
  /** Shop settings the app shows. */
  settings?(): Promise<ShopSettings>;
  /** Save settings. UPI change or employee mode OFF needs the owner PIN once one is set. */
  saveSettings?(s: { upiId?: string; employeeMode?: boolean; pin?: string }): Promise<PinResult>;
  setOwnerPin?(oldPin: string | undefined, newPin: string): Promise<PinResult | 'bad_pin'>;
  checkOwnerPin?(pin: string): Promise<PinResult | 'no_pin'>;
}

/** v1.3 */
export interface ItemActivity { id: string; name: string; createdAt?: string; lastUsedAt?: string; active: boolean }
export interface ReminderLog { id: string; partyId: string; amount: number; at: string; status: 'sent' | 'dismissed' | 'paid' | 'draft' }
export interface SupplierOrder { id: string; supplierId: string; supplierName?: string; status: 'draft' | 'pending' | 'sent' | 'received' | 'partial' | 'cancelled'; at: string; lines: OrderLine[] }
export interface ShopSettings { upiId?: string; employeeMode: boolean; hasPin: boolean; persisted: boolean }
export type PinResult = 'ok' | 'wrong' | 'locked' | 'bad_upi';

/** Implemented by Jaivin in packages/api-client (calls apps/api). */
export interface AgentPort {
  parseL3(text: string, memory: ShopMemory): Promise<Envelope>;
  advice(question: string, summary?: DaySummary): Promise<string>;
}
