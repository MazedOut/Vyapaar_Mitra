// Bill / photo scanning tests: 3 fixtures from tests/fixtures/, fuzzy matching, Zod retry-once,
// blurry/missing-key/network errors, purchase save + supplier payable + price_history + >5% alert, and 1600px compression math.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Hono } from 'hono';
import { demoMemory, matchItem, matchSupplier } from '@vyapaar/core';
import { createScanBillRoute } from '../src/routes/scan-bill';
import { BLURRY_MESSAGE, NO_KEY_MESSAGE, type VisionCaller } from '../src/services/billOcr';
import { getBalanceOf, getPriceHistory, resetAllStores } from '../src/services/store';
import { fitDimensions } from '../../web/src/features/bill-scan/compressImage';

// Keep unit tests deterministic, instant, and strictly offline.
process.env.DATA_MODE = 'demo';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';

interface BillFixture {
  description: string;
  ocrResponse: {
    supplier_name: string;
    bill_date: string;
    items: { name: string; qty: number; unit: string; rate: number; amount: number }[];
    total: number;
    confidence: number;
  };
  expected: {
    supplierId?: string;
    supplierIsNew: boolean;
    newItems: string[];
    priceAlertItems: string[];
  };
}

function loadFixture(fileName: string): BillFixture {
  const full = resolve(import.meta.dirname, '../../../tests/fixtures', fileName);
  return JSON.parse(readFileSync(full, 'utf8')) as BillFixture;
}

const bill1 = loadFixture('bill-1-sharma-traders.json');
const bill2 = loadFixture('bill-2-patel-wholesale.json');
const bill3 = loadFixture('bill-3-hindi-kisan.json');

// Minimal valid base64 dummy JPEG payload (accepted by parseImageInput).
const DUMMY_IMAGE = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes-for-unit-test-bill-ocr-1234567890').toString('base64');

function makeTestApp(visionCaller: VisionCaller) {
  const a = new Hono();
  a.route('/api/scan-bill', createScanBillRoute({ visionCaller }));
  return a;
}

async function postJson(target: Hono, path: string, body: unknown) {
  const res = await target.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as Record<string, any> };
}

beforeEach(() => {
  resetAllStores();
});

describe('Fuzzy matcher wrappers (matchSupplier / matchItem)', () => {
  it('matches known suppliers with typos, suffixes, and marks unknown as new', () => {
    const exact = matchSupplier('Sharma Traders', demoMemory);
    assert.equal(exact.id, 's1');
    assert.equal(exact.isNew, false);

    const typo = matchSupplier('Patel Wholesel', demoMemory);
    assert.equal(typo.id, 's2');
    assert.equal(typo.isNew, false);

    const suffix = matchSupplier('Sharma Traders Pvt Ltd', demoMemory);
    assert.equal(suffix.id, 's1');
    assert.equal(suffix.isNew, false);

    const unknown = matchSupplier('किसान ट्रेडर्स', demoMemory);
    assert.equal(unknown.id, undefined);
    assert.equal(unknown.isNew, true);
  });

  it('matches known items in Hinglish, Hindi, pack suffix, and marks unmatched as new', () => {
    assert.equal(matchItem('Cheeni', demoMemory).id, 'i1');
    assert.equal(matchItem('चीनी', demoMemory).id, 'i1');
    assert.equal(matchItem('चावल', demoMemory).id, 'i2');
    assert.equal(matchItem('Fortune Tel 1L', demoMemory).id, 'i5');
    assert.equal(matchItem('Maggi', demoMemory).id, 'i6');

    const fresh = matchItem('Vim Bar 200g', demoMemory);
    assert.equal(fresh.id, undefined);
    assert.equal(fresh.isNew, true);
  });
});

describe('Image compression sizing helper (max 1600px)', () => {
  it('downscales landscape and portrait photos while preserving aspect ratio and never upscaling', () => {
    assert.deepEqual(fitDimensions(4000, 3000, 1600), { width: 1600, height: 1200 });
    assert.deepEqual(fitDimensions(2400, 3200, 1600), { width: 1200, height: 1600 });
    assert.deepEqual(fitDimensions(1024, 768, 1600), { width: 1024, height: 768 });
  });
});

describe('POST /api/scan-bill & confirm with 3 sample bill fixtures', () => {
  for (const [label, fixture] of [
    ['bill-1-sharma-traders', bill1],
    ['bill-2-patel-wholesale', bill2],
    ['bill-3-hindi-kisan', bill3],
  ] as const) {
    it(`scans ${label}, matches entities, flags new items & >5% price badha alerts`, async () => {
      const testApp = makeTestApp(async () => ({
        ok: true,
        text: JSON.stringify(fixture.ocrResponse),
      }));

      const res = await postJson(testApp, '/api/scan-bill', {
        shopId: `shop-${label}`,
        image: DUMMY_IMAGE,
      });

      assert.equal(res.status, 200);
      assert.equal(res.data.attempts, 1);
      assert.equal(Boolean(res.data.supplier.isNew), fixture.expected.supplierIsNew);
      if (fixture.expected.supplierId) {
        assert.equal(res.data.supplier.id, fixture.expected.supplierId);
      }

      const newItems = (res.data.items as any[]).filter(i => i.isNew).map(i => i.name);
      assert.deepEqual(newItems, fixture.expected.newItems);

      const alertItems = (res.data.priceAlerts as any[]).map(a => a.itemName);
      assert.deepEqual(alertItems, fixture.expected.priceAlertItems);
    });
  }

  it('saves purchase on confirm, adds supplier payable, updates price_history, and detects follow-up >5% rise', async () => {
    const shopId = 'demo-shop';
    const beforeSharma = await getBalanceOf(shopId, 's1');

    const testApp = makeTestApp(async () => ({
      ok: true,
      text: JSON.stringify(bill1.ocrResponse),
    }));

    const scan = await postJson(testApp, '/api/scan-bill', { shopId, image: DUMMY_IMAGE });
    assert.equal(scan.status, 200);
    assert.equal(scan.data.priceAlerts.length, 1);
    assert.equal(scan.data.priceAlerts[0].itemName, 'Sugar');
    assert.equal(scan.data.priceAlerts[0].changePct, 7.1); // 42 -> 45

    const confirm = await postJson(testApp, '/api/scan-bill/confirm', {
      shopId,
      userId: 'owner',
      supplier_name: scan.data.supplier.name,
      supplier_id: scan.data.supplier.id,
      bill_date: scan.data.bill_date,
      items: scan.data.items.map((it: any) => ({
        name: it.name,
        matchedId: it.matchedItem.id,
        isNew: it.isNew,
        qty: it.qty,
        unit: it.unit,
        rate: it.rate,
        amount: it.amount,
      })),
      total: scan.data.total,
      confidence: scan.data.confidence,
    });

    assert.equal(confirm.status, 200);
    assert.ok(confirm.data.saved?.id);
    assert.equal(confirm.data.priceHistoryAdded, 3);
    assert.match(confirm.data.reply, /Price badha/i);

    const afterSharma = await getBalanceOf(shopId, 's1');
    assert.equal(afterSharma.balance, beforeSharma.balance + bill1.ocrResponse.total);

    const history = getPriceHistory(shopId);
    assert.equal(history.length, 3);
    assert.equal(history[0].side, 'buy');
    assert.equal(history[0].source, 'bill');
    assert.equal(history[0].price, 45);

    // Follow-up scan with Sugar at 47 (+4.4% from new 45) should NOT trigger alert anymore.
    const nextApp = makeTestApp(async () => ({
      ok: true,
      text: JSON.stringify({
        supplier_name: 'Sharma Traders',
        bill_date: '2026-12-20',
        items: [{ name: 'Sugar', qty: 10, unit: 'kg', rate: 47, amount: 470 }],
        total: 470,
        confidence: 0.92,
      }),
    }));
    const nextScan = await postJson(nextApp, '/api/scan-bill', { shopId, image: DUMMY_IMAGE });
    assert.equal(nextScan.status, 200);
    assert.equal(nextScan.data.priceAlerts.length, 0);
  });

  it('retries once when Gemini returns invalid JSON/Zod output, then succeeds', async () => {
    let calls = 0;
    const testApp = makeTestApp(async () => {
      calls++;
      if (calls === 1) {
        return { ok: true, text: '{"supplier_name": "Sharma Traders", "items": "not-an-array"}' };
      }
      return { ok: true, text: JSON.stringify(bill1.ocrResponse) };
    });

    const res = await postJson(testApp, '/api/scan-bill', { shopId: 'retry-shop', image: DUMMY_IMAGE });
    assert.equal(res.status, 200);
    assert.equal(calls, 2);
    assert.equal(res.data.attempts, 2);
    assert.equal(res.data.supplier.id, 's1');
  });

  it('returns "Photo saaf nahi hai, dobara lo" when invalid twice or blurry/low-confidence', async () => {
    const invalidTwice = makeTestApp(async () => ({ ok: true, text: 'not json at all' }));
    const r1 = await postJson(invalidTwice, '/api/scan-bill', { shopId: 'bad-1', image: DUMMY_IMAGE });
    assert.equal(r1.status, 422);
    assert.equal(r1.data.attempts, 2);
    assert.equal(r1.data.error.message, BLURRY_MESSAGE);

    const blurry = makeTestApp(async () => ({
      ok: true,
      text: JSON.stringify({
        supplier_name: 'Unclear',
        bill_date: '',
        items: [],
        total: 0,
        confidence: 0.2,
      }),
    }));
    const r2 = await postJson(blurry, '/api/scan-bill', { shopId: 'bad-2', image: DUMMY_IMAGE });
    assert.equal(r2.status, 422);
    assert.equal(r2.data.error.code, 'BLURRY_IMAGE');
    assert.equal(r2.data.error.message, BLURRY_MESSAGE);
  });

  it('returns clear errors when Gemini key is missing or network fails', async () => {
    const noKeyApp = makeTestApp(async () => ({
      ok: false,
      reason: 'unconfigured',
      error: 'GEMINI_API_KEY missing',
    }));
    const r1 = await postJson(noKeyApp, '/api/scan-bill', { shopId: 'no-key', image: DUMMY_IMAGE });
    assert.equal(r1.status, 503);
    assert.equal(r1.data.error.code, 'GEMINI_NOT_CONFIGURED');
    assert.equal(r1.data.error.message, NO_KEY_MESSAGE);

    const offlineApp = makeTestApp(async () => ({
      ok: false,
      reason: 'api_error',
      error: 'fetch failed',
    }));
    const r2 = await postJson(offlineApp, '/api/scan-bill', { shopId: 'net-err', image: DUMMY_IMAGE });
    assert.equal(r2.status, 502);
    assert.equal(r2.data.error.code, 'API_ERROR');
    assert.match(r2.data.error.message, /Internet/i);
  });
});
