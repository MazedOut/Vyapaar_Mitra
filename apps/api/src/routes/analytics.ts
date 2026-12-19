// OWNER: Jaivin (apps/api). GET /api/analytics and GET /api/analytics/scores (beta Khata scores).
import { Hono } from 'hono';
import { buildAnalyticsBundle, buildKhataScores } from '../services/analyticsData';
import { DEMO_SHOP_ID, resolveUserRole } from '../services/store';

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
  });
