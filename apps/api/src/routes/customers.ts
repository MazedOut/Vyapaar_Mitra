import { randomBytes } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { authStore } from '../services/auth-store';
import { digest } from '../services/auth-rate-limit';
import { DEMO_SHOP_ID, invalidateMemory } from '../services/store';
import { history, page } from '../services/customer-ledger';
import { linkBase } from './link-base';

const create = z.object({
  name: z.string().trim().min(2).max(60),
  phone: z.string().trim().transform(s => s.replace(/[\s()-]/g, '')).pipe(z.string().regex(/^(?:\+?91)?[6-9]\d{9}$/))
    .transform(s => '91' + s.slice(-10)),
  creditLimit: z.number().min(0).max(9999999999).optional(),
});
export const paging = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(200),
  before: z.string().datetime({offset: true}).optional(),
  beforeId: z.string().max(100).optional(),
});
export async function lookup(id: string) {
  return (await (await authStore()).listParties?.('all'))?.find(p => p.id === id);
}
async function archive(c: Context, value: boolean) {
  const id = c.req.param('id') ?? '';
  if (!await lookup(id)) return c.json({ error: { code: 'NOT_FOUND' } }, 404);
  const data = await authStore();
  if (value) await data.archiveParty!(id);
  else await data.restoreParty!(id);
  return c.json({ id, archived: value });
}
export const customers = new Hono()
  .get('/', async c => {
    const status = z.enum(['active', 'archived', 'all']).safeParse(c.req.query('status') ?? 'active');
    if (!status.success) return c.json({ error: { code: 'INVALID_STATUS' } }, 422);
    return c.json(await (await authStore()).listParties!(status.data));
  })
  .post('/', async c => {
    const parsed = create.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: { code: 'INVALID_CUSTOMER' } }, 422);
    const id = await (await authStore()).createParty!(parsed.data);
    if (!id) return c.json({ error: { code: 'DUPLICATE' } }, 409);
    invalidateMemory(DEMO_SHOP_ID);
    return c.json({ id }, 201);
  })
  .post('/:id/archive', c => archive(c, true))
  .post('/:id/restore', c => archive(c, false))
  .post('/:id/invite', async c => {
    const id = c.req.param('id');
    const party = await lookup(id);
    if (!party || party.archived || !party.phone) return c.json({ error: { code: 'INVITE_UNAVAILABLE' } }, 409);
    const data = await authStore();
    const code = randomBytes(6).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    await data.createInvite!(id, digest(code), expiresAt);
    const link = linkBase(c) + '/join/' + encodeURIComponent(await data.khataToken(id));
    return c.json({ code, link, expiresAt });
  })
  .get('/:id/history', async c => {
    const id = c.req.param('id');
    if (!await lookup(id)) return c.json({ error: { code: 'NOT_FOUND' } }, 404);
    const p = paging.safeParse(c.req.query());
    if (!p.success) return c.json({ error: { code: 'INVALID_PAGE' } }, 422);
    return c.json(page(await history(id), p.data.limit, p.data.before, true, p.data.beforeId));
  })
  .onError((_err, c) => c.json({ error: { code: 'CUSTOMERS_UNAVAILABLE' } }, 503));
