import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { DEMO_SHOP_ID } from '../services/store';
import { getConfig } from '../services/env';
import { identity, sessionShop } from '../services/auth-identity';
import { issue } from '../services/auth-tokens';
import { reserve } from '../services/auth-rate-limit';
import { customer, describe, owner, status } from '../services/auth-store';

const form = z.object({ shopId: z.string().optional(), pin: z.string().regex(/^\d{4,6}$/) });
const invitation = z.object({ invite: z.string().trim().regex(/^[\w-]{4,128}$/), phoneLast4: z.string().regex(/^\d{4}$/) });
function limited(c: Context, code: string, retryAfter: number) {
  c.header('Retry-After', String(retryAfter));
  return c.json({ error: { code }, retryAfter, attemptsLeft: 0 }, 429);
}
async function login(c: Context, partyId?: string) {
  const { session, token } = issue(sessionShop(), partyId);
  const info = await describe(session);
  return info ? c.json({ ...info, token }) : c.json({ error: { code: 'LOGIN_REQUIRED' } }, 401);
}
async function shopkeeper(c: Context, setup: boolean) {
  const input = form.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: { code: 'BAD_PIN' } }, 422);
  const { shopId, pin } = input.data;
  if (shopId && shopId !== DEMO_SHOP_ID && shopId !== getConfig().supabaseShopId) return c.json({ error: { code: 'WRONG_PIN' } }, 403);
  const result = await owner(pin, setup);
  if (result === 'exists') return c.json({ error: { code: 'PIN_EXISTS' } }, 409);
  if (result === 'unset') return c.json({ error: { code: 'PIN_REQUIRED' } }, 409);
  if (result === 'ok') return login(c);
  if (result.retryAfter) return limited(c, 'PIN_LOCKED', result.retryAfter);
  return c.json({ error: { code: 'WRONG_PIN' }, attemptsLeft: result.attemptsLeft }, 403);
}

export const authRoutes = new Hono()
  .use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  })
  .get('/status', async c => c.json(await status()))
  .post('/owner', c => shopkeeper(c, false))
  .post('/owner/setup', c => shopkeeper(c, true))
  .post('/customer', async c => {
    const input = invitation.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: { code: 'INVALID_INVITE' } }, 403);
    const limit = reserve(c, input.data.invite);
    if (limit.retryAfter) return limited(c, 'RATE_LIMITED', limit.retryAfter);
    const party = await customer(input.data.invite, input.data.phoneLast4);
    if (!party) return c.json({ error: { code: 'INVALID_INVITE' } }, 403);
    limit.success();
    if (party === 'archived') return c.json({ error: { code: 'ARCHIVED' } }, 403);
    return login(c, party.id);
  })
  .get('/me', async c => {
    const s = identity(c);
    const info = s && await describe(s);
    return info ? c.json(info) : c.json({ error: { code: 'LOGIN_REQUIRED' } }, 401);
  })
  .post('/logout', c => c.json({ ok: true }))
  .onError((_err, c) => c.json({ error: { code: 'AUTH_UNAVAILABLE' } }, 503));
