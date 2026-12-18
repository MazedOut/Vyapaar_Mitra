// OWNER: Jaivin (apps/api). Server-side Supabase REST client (service role key strictly from env).
// Uses native fetch with timeouts (no extra dependencies). Never exposes the service role key.
import type { Correction, DaySummary, Envelope, PartyBalance, ShopMemory } from '@vyapaar/core';
import { getConfig } from './env';

export function isSupabaseConfigured(): boolean {
  const cfg = getConfig();
  return Boolean(cfg.supabaseUrl && cfg.supabaseServiceRoleKey);
}

const TOKEN_RE = /^[A-Za-z0-9_-]{4,128}$/;

async function rest<T>(path: string, init: RequestInit = {}, timeoutMs = 5000): Promise<T> {
  const cfg = getConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseServiceRoleKey) {
    throw new Error('Supabase is not configured');
  }
  const url = `${cfg.supabaseUrl}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      apikey: cfg.supabaseServiceRoleKey,
      Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`,
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Supabase REST error ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface KhataLookupResult {
  shopName: string;
  upiId: string;
  name: string;
  balance: number;
  entries: { at: string; text: string }[];
  token: string;
}

export async function getShopMemberRole(shopId: string, userId: string): Promise<'owner' | 'employee' | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const q = new URLSearchParams({
      shop_id: `eq.${shopId}`,
      user_id: `eq.${userId}`,
      select: 'role',
      limit: '1',
    });
    const rows = await rest<{ role: string }[]>(`/rest/v1/shop_members?${q}`);
    const role = rows[0]?.role;
    return role === 'owner' || role === 'employee' ? role : null;
  } catch {
    return null;
  }
}

export async function lookupKhataByToken(token: string): Promise<KhataLookupResult | null> {
  if (!isSupabaseConfigured() || !TOKEN_RE.test(token)) return null;
  const partyQ = new URLSearchParams({
    khata_token: `eq.${token}`,
    select: 'id,shop_id,name',
    limit: '1',
  });
  const parties = await rest<{ id: string; shop_id: string; name: string }[]>(`/rest/v1/parties?${partyQ}`);
  const party = parties[0];
  if (!party) return null;

  const [shops, balances, txs] = await Promise.all([
    rest<{ name: string; upi_id?: string | null }[]>(
      `/rest/v1/shops?id=eq.${encodeURIComponent(party.shop_id)}&select=name,upi_id&limit=1`,
    ),
    rest<{ balance?: number | string }[]>(
      `/rest/v1/party_balances?party_id=eq.${encodeURIComponent(party.id)}&select=balance&limit=1`,
    ).catch(() => []),
    rest<{ created_at: string; kind: string; total: number; raw_text?: string }[]>(
      `/rest/v1/transactions?party_id=eq.${encodeURIComponent(party.id)}&status=eq.active&order=created_at.desc&limit=10&select=created_at,kind,total,raw_text`,
    ).catch(() => []),
  ]);

  const shop = shops[0];
  const balance = Number(balances[0]?.balance ?? 0) || 0;
  return {
    shopName: shop?.name ?? 'Vyapaar Mitra Shop',
    upiId: shop?.upi_id ?? '',
    name: party.name,
    balance,
    entries: txs.map(t => ({
      at: new Date(t.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }),
      text: `${t.kind.replace('_', ' ')} · ₹${Number(t.total).toLocaleString('en-IN')}`,
    })),
    token,
  };
}

export async function supabaseLoadMemory(shopId: string): Promise<ShopMemory | null> {
  if (!isSupabaseConfigured()) return null;
  const [shops, parties, items] = await Promise.all([
    rest<{ name: string; upi_id?: string | null; confirm_limit?: number | null }[]>(
      `/rest/v1/shops?id=eq.${encodeURIComponent(shopId)}&select=name,upi_id,confirm_limit&limit=1`,
    ),
    rest<{ id: string; name: string; type: 'customer' | 'supplier'; aliases?: string[]; phone?: string; credit_limit?: number }[]>(
      `/rest/v1/parties?shop_id=eq.${encodeURIComponent(shopId)}&select=id,name,type,aliases,phone,credit_limit`,
    ),
    rest<{ id: string; name: string; unit: 'kg' | 'l' | 'pc' | 'pkt'; aliases?: string[]; sell_price?: number; buy_price?: number }[]>(
      `/rest/v1/items?shop_id=eq.${encodeURIComponent(shopId)}&select=id,name,unit,aliases,sell_price,buy_price`,
    ),
  ]);
  const shop = shops[0];
  if (!shop) return null;
  return {
    shopName: shop.name,
    upiId: shop.upi_id ?? undefined,
    confirmLimit: Number(shop.confirm_limit ?? 5000),
    parties: parties.map(p => ({
      id: p.id,
      name: p.name,
      type: p.type,
      aliases: p.aliases ?? [],
      phone: p.phone ?? undefined,
      creditLimit: p.credit_limit !== undefined && p.credit_limit !== null ? Number(p.credit_limit) : undefined,
    })),
    items: items.map(i => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      aliases: i.aliases ?? [],
      sellPrice: i.sell_price !== undefined && i.sell_price !== null ? Number(i.sell_price) : undefined,
      buyPrice: i.buy_price !== undefined && i.buy_price !== null ? Number(i.buy_price) : undefined,
    })),
  };
}

export async function supabaseSaveAction(shopId: string, env: Envelope): Promise<{ id: string; savedAt: string }> {
  const result = await rest<{ id?: string; saved_at?: string; savedAt?: string }>('/rest/v1/rpc/save_action', {
    method: 'POST',
    body: JSON.stringify({ payload: { shop_id: shopId, ...env } }),
  });
  return {
    id: result?.id ?? crypto.randomUUID(),
    savedAt: result?.savedAt ?? result?.saved_at ?? new Date().toISOString(),
  };
}

export async function supabaseUndoLast(shopId: string): Promise<{ undoneId: string } | null> {
  const result = await rest<{ undone_id?: string; undoneId?: string } | null>('/rest/v1/rpc/undo_last', {
    method: 'POST',
    body: JSON.stringify({ p_shop_id: shopId }),
  });
  const id = result?.undoneId ?? result?.undone_id;
  return id ? { undoneId: id } : null;
}

export async function supabaseBalances(shopId: string, type?: 'customer' | 'supplier'): Promise<PartyBalance[]> {
  const q = new URLSearchParams({ shop_id: `eq.${shopId}`, select: 'id,name,type,phone,balance' });
  if (type) q.set('type', `eq.${type}`);
  const rows = await rest<{ id: string; name: string; type: 'customer' | 'supplier'; phone?: string; balance: number }[]>(
    `/rest/v1/party_balances?${q}`,
  );
  return rows.map(r => ({ ...r, balance: Number(r.balance) || 0 }));
}

export async function supabaseTodaySummary(shopId: string): Promise<DaySummary> {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await rest<{
    date?: string;
    total?: number;
    upi?: number;
    cash?: number;
    card?: number;
    udhaar_given?: number;
    udhaar_back?: number;
    entries?: number;
  }[]>(`/rest/v1/day_summary?shop_id=eq.${encodeURIComponent(shopId)}&limit=1`);
  const r = rows[0];
  return {
    date: r?.date ?? today,
    total: Number(r?.total ?? 0),
    upi: Number(r?.upi ?? 0),
    cash: Number(r?.cash ?? 0),
    card: Number(r?.card ?? 0),
    udhaarGiven: Number(r?.udhaar_given ?? 0),
    udhaarBack: Number(r?.udhaar_back ?? 0),
    entries: Number(r?.entries ?? 0),
  };
}

export async function supabaseSaveCorrection(shopId: string, c: Correction): Promise<void> {
  await rest('/rest/v1/corrections', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      shop_id: shopId,
      raw_text: c.raw,
      wrong_json: c.wrong,
      fixed_json: c.fixed,
      layer: c.layer,
    }),
  });
}
