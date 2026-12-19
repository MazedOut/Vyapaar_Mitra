import type { LedgerEntry, PartyBalance } from './ports';

export interface NewCustomer { name: string; phone: string; creditLimit?: number }
export interface Customer extends PartyBalance {
  archived: boolean;
  creditLimit?: number;
  lastActivityAt?: string;
  inviteState: 'none' | 'pending' | 'used' | 'expired';
}
export interface CustomerInvite { code: string; link: string; expiresAt: string }
export interface HistoryEntry extends LedgerEntry { source?: string; rawText?: string; parsed_by?: string }
export interface LedgerPage { entries: HistoryEntry[]; before?: string; beforeId?: string }
export interface CustomerSummary {
  shopName: string; shopPhone?: string; upiId?: string; partyName: string; balance: number; oldestDue?: string;
  spending: {
    months: { month: string; purchases: number; payments: number }[];
    split: Record<'upi' | 'cash' | 'card' | 'udhaar', number>;
    averageBasket: number; biggestPurchase: number; vsPreviousMonth: number | null;
  };
}
export interface CustomerAccess {
  setupOwner?(pin: string): Promise<boolean>;
  createParty?(input: NewCustomer): Promise<string | null>;
  archiveParty?(id: string): Promise<void>;
  restoreParty?(id: string): Promise<void>;
  listParties?(status: 'active' | 'archived' | 'all'): Promise<Customer[]>;
  createInvite?(partyId: string, hash: string, expiresAt: string): Promise<void>;
  verifyInvite?(hash: string, consumeFor?: string): Promise<string | undefined>;
  customerHistory?(id: string): Promise<HistoryEntry[]>;
  purchaseText?(id: string, entryIds: string[]): Promise<Record<string, string>>;
  shopPhone?(): Promise<string | undefined>;
}
