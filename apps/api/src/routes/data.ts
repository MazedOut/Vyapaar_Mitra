// OWNER: Jaivin (apps/api). Read-only shop data for the app: GET /api/data/{memory,balances,balance/:id,ledger/:id,summary,khata-token/:id}.
// Writes never come through here: they go through /message -> "pakka?" -> /confirm, and /undo.
import { Hono } from 'hono';
import {
  DEMO_SHOP_ID,
  getBalanceOf,
  getBalances,
  getKhataToken,
  getLedger,
  getTodaySummary,
  loadShopMemory,
  storageMode,
} from '../services/store';

const ID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const shopOf = (q: string | undefined) => (q && ID_RE.test(q) ? q : DEMO_SHOP_ID);
const bad = { error: { code: 'VALIDATION_ERROR', message: 'Invalid id.' } };

export const dataRoutes = new Hono()
  .get('/memory', async c => {
    const shopId = shopOf(c.req.query('shopId'));
    const [memory, mode] = await Promise.all([loadShopMemory(shopId), storageMode(shopId)]);
    return c.json({ memory, storage: mode });
  })
  .get('/balances', async c => {
    const type = c.req.query('type');
    const t = type === 'customer' || type === 'supplier' ? type : undefined;
    return c.json(await getBalances(shopOf(c.req.query('shopId')), t));
  })
  .get('/balance/:partyId', async c => {
    const id = c.req.param('partyId');
    if (!ID_RE.test(id)) return c.json(bad, 422);
    return c.json(await getBalanceOf(shopOf(c.req.query('shopId')), id));
  })
  .get('/ledger/:partyId', async c => {
    const id = c.req.param('partyId');
    if (!ID_RE.test(id)) return c.json(bad, 422);
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') ?? 20) || 20));
    return c.json(await getLedger(shopOf(c.req.query('shopId')), id, limit));
  })
  .get('/summary', async c => c.json(await getTodaySummary(shopOf(c.req.query('shopId')))))
  .get('/khata-token/:partyId', async c => {
    const id = c.req.param('partyId');
    if (!ID_RE.test(id)) return c.json(bad, 422);
    return c.json({ token: await getKhataToken(shopOf(c.req.query('shopId')), id) });
  });
