import { Hono } from 'hono';
import { identity } from '../services/auth-identity';
import { authStore } from '../services/auth-store';
import { authMode } from '../services/auth-config';
import { history, page, spending } from '../services/customer-ledger';
import { buildUpiLink } from '../services/links';
import { lookup, paging } from './customers';

export const me = new Hono()
  .get('/:view', async c => {
    const session = identity(c);
    const preview = session?.role === 'shopkeeper' || (!session && authMode() === 'off');
    const id = preview ? c.req.query('preview') : session?.partyId;
    if (!id) return c.json({ error: { code: 'LOGIN_REQUIRED' } }, 401);
    const party = await lookup(id);
    if (!party || (!preview && party.archived)) return c.json({ error: { code: 'LOGIN_REQUIRED' } }, 401);
    const view = c.req.param('view');
    if (view === 'ledger') {
      const p = paging.safeParse(c.req.query());
      if (!p.success) return c.json({ error: { code: 'INVALID_PAGE' } }, 422);
      const result = page(await history(id), p.data.limit, p.data.before, false, p.data.beforeId);
      const ids = result.entries.filter(r => r.kind === 'sale').map(r => r.id);
      const details = await (await authStore()).purchaseText?.(id, ids);
      for (const entry of result.entries) entry.text = details?.[entry.id] ?? '';
      return c.json(result);
    }
    const data = await authStore();
    const { shopName, upiId } = await data.loadMemory();
    const { balance, oldestDue, name: partyName } = party;
    if (view === 'pay-link') return c.json({ url: buildUpiLink({ shopName, upiId, amount: balance }) });
    if (view !== 'summary') return c.json({ error: { code: 'NOT_FOUND' } }, 404);
    return c.json({ shopName, upiId, shopPhone: await data.shopPhone?.(), partyName, balance, oldestDue,
      spending: spending(await history(id)) });
  })
  .onError((_err, c) => c.json({ error: { code: 'PORTAL_UNAVAILABLE' } }, 503));
