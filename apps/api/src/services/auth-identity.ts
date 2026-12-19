import type { Context } from 'hono';
import type { AuthClaims } from '@vyapaar/core';
import { verify } from './auth-tokens';
import { DEMO_SHOP_ID, wantsSupabase } from './store';
import { getConfig } from './env';

export const sessionShop = () => wantsSupabase() ? getConfig().supabaseShopId : DEMO_SHOP_ID;

export function identity(c: Context) {
  const header = c.req.header('Authorization');
  const s = header && /^Bearer /i.test(header) ? verify(header.slice(7)) : undefined;
  return s?.shopId === sessionShop() ? s : undefined;
}
// Existing handlers read the URL and JSON body directly. Bind both once before dispatch.
export async function bindOwner(c: Context, claims: AuthClaims) {
  // The store uses one shared, server-configured alias for the verified shop.
  const trusted = { shopId: DEMO_SHOP_ID, userId: claims.sub, role: 'owner' };
  const url = new URL(c.req.url);
  for (const [key, value] of Object.entries(trusted)) url.searchParams.set(key, value);
  const { method, headers, signal } = c.req.raw;
  let body: string | undefined;
  if (method === 'POST') {
    body = await c.req.text();
    try {
      const value: unknown = JSON.parse(body);
      if (value && typeof value === 'object' && !Array.isArray(value)) body = JSON.stringify({ ...value, ...trusted });
    } catch { /* Existing validation handles malformed JSON. */ }
  }
  c.req.raw = new Request(url, { method, headers, signal, body });
  c.req.bodyCache = {};
}
