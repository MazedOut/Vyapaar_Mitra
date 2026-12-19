import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app';
import { resetAllStores } from '../src/services/store';

process.env.DATA_MODE = 'demo';
process.env.DEMO_30DAY = '1';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.GEMINI_API_KEY = '';

beforeEach(() => {
  resetAllStores();
});

describe('Page-level insights API (/api/analytics/customers, /suppliers, /party/:id)', () => {
  it('returns rich 30-day customer insights with real Khata scores, overdue30, and remindToday', async () => {
    const res = await app.request('/api/analytics/customers?shopId=demo-shop&range=30d&mode=all');
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;
    assert.ok(json.tiles.totalReceivable > 0);
    assert.ok(json.tiles.totalCollected > 0);
    assert.ok(json.tiles.overdue30Count >= 1);
    assert.ok(json.remindToday.length >= 1);
    assert.ok(json.topCustomers.length >= 3);
    assert.ok(json.partyMeta.some((m: any) => m.khataScore.score !== null && m.khataScore.band !== 'new'));
    assert.ok(json.partyMeta.some((m: any) => m.isNew === true));
  });

  it('returns supplier insights with pay schedule, price alerts, pending orders, and 7d cash flow forecast', async () => {
    const res = await app.request('/api/analytics/suppliers?shopId=demo-shop&range=30d');
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;
    assert.ok(json.tiles.totalPayable > 0);
    assert.ok(json.paySchedule.length >= 1);
    assert.ok(json.priceAlerts.length >= 1);
    assert.ok(json.pendingOrders.length >= 1);
    assert.ok(json.spendBySupplier.length >= 2);
    assert.equal(json.cashFlowForecast.days.length, 7);
  });

  it('returns party detail insights and 404 for unknown party', async () => {
    const ok = await app.request('/api/analytics/party/c2?shopId=demo-shop');
    assert.equal(ok.status, 200);
    const json = (await ok.json()) as Record<string, any>;
    assert.equal(json.partyId, 'c2');
    assert.ok(json.balanceSeries.length >= 2);
    assert.ok(json.scoreReason.length > 0);

    const missing = await app.request('/api/analytics/party/does-not-exist?shopId=demo-shop');
    assert.equal(missing.status, 404);
  });

  it('blocks employees from customer and supplier analytics with 403', async () => {
    const r1 = await app.request('/api/analytics/customers?shopId=demo-shop&role=employee');
    assert.equal(r1.status, 403);
    const r2 = await app.request('/api/analytics/suppliers?shopId=demo-shop&role=employee');
    assert.equal(r2.status, 403);
  });
});
