import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { AuthClaims } from '@vyapaar/core';
import { signingKey } from './auth-config';

const claims = z.object({
  sub: z.string().min(1), role: z.enum(['shopkeeper', 'customer']),
  shopId: z.string().min(1), partyId: z.string().min(1).optional(),
  iat: z.number().int(), exp: z.number().int(),
}).strict();
const mac = (body: string) => createHmac('sha256', signingKey).update(body).digest();
export function issue(shopId: string, partyId?: string, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const session: AuthClaims = {
    sub: partyId ?? 'owner', role: partyId ? 'customer' : 'shopkeeper', shopId, partyId, iat,
    exp: iat + (partyId ? 30 * 86400 : 12 * 3600),
  };
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  return { session, token: payload + '.' + mac(payload).toString('base64url') };
}
export function verify(token: string, now = Date.now()): AuthClaims | undefined {
  if (token.length > 2048 || !/^[\w-]+\.[\w-]{43}$/.test(token)) return;
  const [payload, signature] = token.split('.');
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(mac(payload).toString('base64url')))) return;
  try {
    const value = claims.parse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
    if (value.exp <= now / 1000 || value.iat > now / 1000) return;
    if (value.role === 'customer' ? value.partyId !== value.sub : value.partyId || value.sub !== 'owner') return;
    return value;
  } catch { return; }
}
