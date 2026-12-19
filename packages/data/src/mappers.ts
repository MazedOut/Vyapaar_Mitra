// OWNER: Ananya (packages/data). Convert database rows <-> core types (Envelope, LedgerEntry, PartyBalance, ShopMemory, DaySummary).
import type { DaySummary, LedgerEntry, PartyBalance, ShopItem, ShopMemory, ShopParty } from '@vyapaar/core';
import type { Database } from './database.types';

export type ShopRow = Database['public']['Tables']['shops']['Row'];
export type PartyRow = Database['public']['Tables']['parties']['Row'];
export type ItemRow = Database['public']['Tables']['items']['Row'];
export type PartyBalanceRow = Database['public']['Views']['party_balances']['Row'];
export type LedgerEntryRow = Database['public']['Views']['ledger_entries']['Row'];
export type DaySummaryRow = Database['public']['Views']['day_summary']['Row'];

const MEMORY_UNITS = new Set<ShopItem['unit']>(['kg', 'l', 'pc', 'pkt']);

function toMemoryUnit(unit: string): ShopItem['unit'] {
  if (MEMORY_UNITS.has(unit as ShopItem['unit'])) return unit as ShopItem['unit'];
  if (unit === 'g') return 'kg';
  if (unit === 'ml') return 'l';
  if (unit === 'peti' || unit === 'dozen') return 'pkt';
  if (unit === 'bori') return 'kg';
  return 'pc';
}

export function mapPartyToMemory(row: PartyRow): ShopParty {
  return {
    id: row.id,
    name: row.name,
    type: row.type === 'supplier' ? 'supplier' : 'customer',
    aliases: row.aliases?.length ? row.aliases : undefined,
    phone: row.phone ?? undefined,
    creditLimit: row.credit_limit !== null ? Number(row.credit_limit) : undefined,
  };
}

export function mapItemToMemory(row: ItemRow): ShopItem {
  return {
    id: row.id,
    name: row.name,
    unit: toMemoryUnit(row.unit),
    aliases: row.aliases?.length ? row.aliases : undefined,
    sellPrice: row.sell_price !== null ? Number(row.sell_price) : undefined,
    buyPrice: row.buy_price !== null ? Number(row.buy_price) : undefined,
    ...(row.active === false ? { active: false } : {}),
  };
}

export function mapShopMemory(shop: ShopRow, parties: PartyRow[], items: ItemRow[]): ShopMemory {
  return {
    shopName: shop.name,
    upiId: shop.upi_id ?? undefined,
    confirmLimit: Number(shop.confirm_limit ?? 5000),
    parties: parties.map(mapPartyToMemory),
    items: items.map(mapItemToMemory),
  };
}

export function mapPartyBalance(row: PartyBalanceRow): PartyBalance {
  return {
    id: row.id ?? '',
    name: row.name ?? '',
    type: row.type === 'supplier' ? 'supplier' : 'customer',
    phone: row.phone ?? undefined,
    balance: Number(row.balance ?? 0),
    oldestDue: row.oldest_due ?? undefined,
  };
}

export function mapLedgerEntry(row: LedgerEntryRow): LedgerEntry {
  const rawSplits = Array.isArray(row.splits) ? row.splits : [];
  const splits = rawSplits
    .filter((s): s is { method: string; amount: number | string } => typeof s === 'object' && s !== null && 'method' in s)
    .map(s => ({
      method: s.method as LedgerEntry['splits'][number]['method'],
      amount: Number(s.amount ?? 0),
    }));

  return {
    id: row.id ?? '',
    at: row.created_at ?? new Date().toISOString(),
    kind: (row.kind ?? 'sale') as LedgerEntry['kind'],
    total: Number(row.total ?? 0),
    splits,
    text: (row.card_text && row.card_text.trim()) ? row.card_text : (row.raw_text ?? ''),
    status: row.status === 'undone' ? 'undone' : 'active',
  };
}

export function mapDaySummary(row: DaySummaryRow | null, dateIst: string): DaySummary {
  if (!row) {
    return { date: dateIst, total: 0, upi: 0, cash: 0, card: 0, udhaarGiven: 0, udhaarBack: 0, entries: 0 };
  }
  return {
    date: row.summary_date ?? dateIst,
    total: Number(row.total ?? 0),
    upi: Number(row.upi ?? 0),
    cash: Number(row.cash ?? 0),
    card: Number(row.card ?? 0),
    udhaarGiven: Number(row.udhaar_given ?? 0),
    udhaarBack: Number(row.udhaar_back ?? 0),
    entries: Number(row.entries ?? 0),
  };
}
