// OWNER: Jaivin (apps/api). Read-only shop data for the app: GET /api/data/{memory,balances,balance/:id,ledger/:id,summary,khata-token/:id}.
// Writes never come through here: they go through /message -> "pakka?" -> /confirm, and /undo.
import { Hono } from 'hono';
import { isLearnable, isTrusted, learnedLabel, supplierPrices, toTrainingJsonl } from '@vyapaar/core';
import {
  DEMO_SHOP_ID,
  getBalanceOf,
  getBalances,
  getKhataToken,
  getLedger,
  getShopState,
  getTodaySummary,
  learningStatus,
  listLearned,
  loadShopMemory,
  storageMode,
} from '../services/store';

const ID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const shopOf = (q: string | undefined) => (q && ID_RE.test(q) ? q : DEMO_SHOP_ID);
const bad = { error: { code: 'VALIDATION_ERROR', message: 'Invalid id.' } };

export const dataRoutes = new Hono()
  // What this shop has learned (Settings list), or ?format=jsonl: phrase -> Envelope training lines (scripts/export-training.ts).
  .get('/corrections', async c => {
    const shopId = shopOf(c.req.query('shopId'));
    const learning = await learningStatus(shopId);
    if (learning === 'needs_migration_005') {
      return c.json({ error: { code: 'MIGRATION_005_MISSING', message: 'Run supabase/migrations/005_learning.sql first.' }, learning }, 409);
    }
    const [rows, memory] = await Promise.all([listLearned(shopId), loadShopMemory(shopId)]);
    if (c.req.query('format') === 'jsonl') {
      c.header('content-type', 'application/x-ndjson; charset=utf-8');
      return c.body(toTrainingJsonl(rows));
    }
    return c.json({
      learning,
      rows: rows.map(r => ({
        field: r.field,
        phrase: r.phrase,
        value: r.value,
        label: learnedLabel(memory, r.field, r.value),
        count: r.count,
        lastUsed: r.lastUsed,
        trusted: isLearnable(r.field, r.value) && isTrusted(r),
        learnable: isLearnable(r.field, r.value),
      })),
    });
  })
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
  })
  // v1.3: Supplier price comparison per item (cheapest first) from real purchase records.
  .get('/price-comparison', async c => {
    const shopId = shopOf(c.req.query('shopId'));
    const filterItemId = c.req.query('itemId');
    const state = getShopState(shopId);
    await state.ready;
    const since = new Date(Date.now() - 180 * 86_400_000).toISOString();
    const [memory, purchases] = await Promise.all([
      loadShopMemory(shopId),
      state.data.purchases?.(since) ?? Promise.resolve([]),
    ]);
    const items = filterItemId ? memory.items.filter(i => i.id === filterItemId) : memory.items;
    const rows = items
      .map(item => ({
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        suppliers: supplierPrices(purchases, item.id),
      }))
      .filter(r => r.suppliers.length > 0);
    return c.json({ items: rows });
  });
