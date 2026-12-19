// OWNER: Jaivin (apps/api). GET /api/analytics, /scores, /customers, /suppliers, /party/:id.
import { Hono } from 'hono';
import type { DateRangeKey, PaymentModeFilter } from '@vyapaar/core';
import {
  buildAnalyticsBundle,
  buildCustomerInsights,
  buildKhataScores,
  buildPartyDetailInsights,
  buildSupplierInsights,
} from '../services/analyticsData';
import { DEMO_SHOP_ID, resolveUserRole } from '../services/store';

function parseRange(raw?: string): DateRangeKey {
  if (raw === 'today' || raw === '7d' || raw === '30d' || raw === 'month' || raw === 'custom') return raw;
  return '30d';
}

function parseMode(raw?: string): PaymentModeFilter {
  if (raw === 'cash' || raw === 'upi' || raw === 'card') return raw;
  return 'all';
}

export const analyticsRoute = new Hono()
  .get('/', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    const userId = c.req.query('userId') ?? 'owner';
    const claimedRole = c.req.query('role') as 'owner' | 'employee' | undefined;
    const days = Math.min(90, Math.max(7, Number(c.req.query('days') ?? 30) || 30));

    const role = await resolveUserRole(shopId, userId, claimedRole);
    if (role === 'employee') {
      return c.json(
        { error: { code: 'FORBIDDEN', message: 'Analytics sirf shop owner dekh sakta hai.' } },
        403,
      );
    }

    const bundle = await buildAnalyticsBundle(shopId, days);
    return c.json(bundle);
  })
  .get('/scores', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    const result = await buildKhataScores(shopId);
    return c.json(result);
  })
  .get('/customers', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    const userId = c.req.query('userId') ?? 'owner';
    const claimedRole = c.req.query('role') as 'owner' | 'employee' | undefined;
    const role = await resolveUserRole(shopId, userId, claimedRole);
    if (role === 'employee') {
      return c.json({ error: { code: 'FORBIDDEN', message: 'Customer insights sirf shop owner dekh sakta hai.' } }, 403);
    }
    const result = await buildCustomerInsights(shopId, {
      range: parseRange(c.req.query('range')),
      from: c.req.query('from'),
      to: c.req.query('to'),
      mode: parseMode(c.req.query('mode')),
    });
    return c.json(result);
  })
  .get('/suppliers', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    const userId = c.req.query('userId') ?? 'owner';
    const claimedRole = c.req.query('role') as 'owner' | 'employee' | undefined;
    const role = await resolveUserRole(shopId, userId, claimedRole);
    if (role === 'employee') {
      return c.json({ error: { code: 'FORBIDDEN', message: 'Supplier insights sirf shop owner dekh sakta hai.' } }, 403);
    }
    const result = await buildSupplierInsights(shopId, {
      range: parseRange(c.req.query('range')),
      from: c.req.query('from'),
      to: c.req.query('to'),
      supplierId: c.req.query('supplierId'),
      itemId: c.req.query('itemId'),
    });
    return c.json(result);
  })
  .get('/party/:id', async c => {
    const shopId = c.req.query('shopId') ?? DEMO_SHOP_ID;
    const partyId = c.req.param('id');
    const result = await buildPartyDetailInsights(shopId, partyId);
    if (!result) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Party not found.' } }, 404);
    }
    return c.json(result);
  });
