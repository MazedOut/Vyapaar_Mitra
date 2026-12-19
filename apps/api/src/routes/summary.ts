// OWNER: Jaivin (apps/api). GET /summary/daily and GET /metrics.
import { Hono } from 'hono';
import { buildDetailedDailySummary } from '../services/analyticsData';
import { metrics } from '../services/metrics';
import { getActiveReorderList, getBalances, resolveUserRole } from '../services/store';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export const summary = new Hono().get('/daily', async c => {
  const t0 = performance.now();
  const shopId = c.req.query('shopId') ?? 'demo-shop';
  const userId = c.req.query('userId') ?? 'owner';
  const claimedRole = c.req.query('role') as 'owner' | 'employee' | undefined;

  const role = await resolveUserRole(shopId, userId, claimedRole);
  if (role === 'employee') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Daily totals sirf shop owner dekh sakta hai.' } },
      403,
    );
  }

  const [detailed, balances] = await Promise.all([
    buildDetailedDailySummary(shopId),
    getBalances(shopId),
  ]);
  const daySummary = detailed.summary;
  const snap = metrics.snapshot();
  const totalCustomerDue = balances
    .filter(b => b.type === 'customer' && b.balance > 0)
    .reduce((s, b) => s + b.balance, 0);
  const totalSupplierDue = balances
    .filter(b => b.type === 'supplier' && b.balance > 0)
    .reduce((s, b) => s + b.balance, 0);
  const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);

  return c.json({
    summary: daySummary,
    storage: detailed.storage,
    shopName: detailed.shopName,
    summaryText: detailed.summaryText,
    whatsappShareUrl: detailed.whatsappShareUrl,
    dues: { customerTotal: totalCustomerDue, supplierTotal: totalSupplierDue },
    reorderList: getActiveReorderList(shopId),
    metrics: {
      totalRequests: snap.totalRequests,
      byLayer: snap.byLayer,
      l1HandledPct: snap.l1HandledPct,
      localHandledPct: snap.localHandledPct,
      medianLatencyMs: snap.medianLatencyMs,
      headline: snap.headline,
    },
    reply: `Aaj ka total ${inr(daySummary.total)} (${daySummary.entries} entries) · UPI ${inr(daySummary.upi)}, cash ${inr(daySummary.cash)}, udhaar diya ${inr(daySummary.udhaarGiven)}, wapas ${inr(daySummary.udhaarBack)}.`,
    latencyMs,
  });
});

export const metricsRoute = new Hono().get('/', c => {
  return c.json(metrics.snapshot());
});
