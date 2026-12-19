// API tests for /api/summary/daily, /api/analytics, /api/analytics/scores, and scripts/seed-demo.ts dataset integrity.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app';
import { addToReorderList, resetAllStores } from '../src/services/store';
import { ANALYTICS_DEMO_SHOP_ID, generate30DayDemoData } from '../../../scripts/seed-demo';

process.env.DATA_MODE = 'demo';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';

async function postJson(path: string, body: unknown) {
  const res = await app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as Record<string, any> };
}

beforeEach(() => {
  resetAllStores();
});

describe('Analytics & enriched Daily Summary API', () => {
  it('computes daily summary from real entries (cash vs UPI, udhaar, supplier payment, reorder due, WhatsApp share)', async () => {
    await postJson('/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'Ramesh ko 2 kilo cheeni, 50 UPI baaki cash',
    });
    await postJson('/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'Ramesh ko 2 kilo cheeni udhaar',
    });
    await postJson('/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'Sharma ko 500 payment',
    });
    addToReorderList('demo-shop', 'i6', 'Maggi', 'owner');

    const res = await app.request('/api/summary/daily?shopId=demo-shop&userId=owner');
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;

    assert.equal(json.summary.upi, 50);
    assert.equal(json.summary.cash, 40);
    assert.equal(json.summary.total, 90);
    assert.equal(json.summary.udhaarGiven, 90);
    assert.equal(json.summary.supplierPayments, 500);
    assert.equal(json.summary.reorderDue.some((r: any) => r.name === 'Maggi'), true);
    assert.ok(json.summaryText.includes('UPI ₹50'));
    assert.ok(json.whatsappShareUrl.startsWith('https://wa.me/?text='));
  });

  it('returns analytics bundle with ageing, top customers, 30-day trend, supplier spend, price history, and beta Khata scores', async () => {
    const res = await app.request('/api/analytics?shopId=demo-shop&userId=owner&days=30');
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;

    assert.equal(json.storage, 'demo');
    assert.equal(json.udhaarAgeing.buckets.length, 3);
    assert.deepEqual(
      json.udhaarAgeing.buckets.map((b: any) => b.key),
      ['0-7', '8-30', '30+'],
    );
    assert.equal(json.collectionTrend.length, 30);
    assert.ok(json.supplierSpend.length >= 2);
    assert.ok(json.topCustomers.length >= 1);
    assert.ok(json.khataScores.every((s: any) => s.beta === true));

    // Employee must be blocked from /api/analytics (403).
    const empRes = await app.request('/api/analytics?shopId=demo-shop&userId=emp-1');
    assert.equal(empRes.status, 403);
  });

  it('returns beta Khata scores at /api/analytics/scores', async () => {
    const res = await app.request('/api/analytics/scores?shopId=demo-shop');
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;
    assert.ok(Array.isArray(json.scores));
    assert.ok(json.scores.every((s: any) => s.beta === true));
  });

  it('generates 30+ days of realistic demo data in a separate shop ID', () => {
    const ds = generate30DayDemoData(new Date('2026-12-19T12:00:00+05:30'));
    assert.equal(ds.shop.id, ANALYTICS_DEMO_SHOP_ID);
    assert.notEqual(ds.shop.id, '11111111-1111-4111-8111-111111111111');
    assert.ok(ds.transactions.length >= 80);
    assert.ok(ds.priceHistory.length >= 30);
    assert.ok(ds.stockEvents.some(e => e.kind === 'khatam'));
  });
});
