// API integration tests for v1.3 Items A–D:
// - Item A: smart reorder, standing orders, 45-day sweep, voice order edit, bill vs pending order match
// - Item B: 3-day reminder throttle, due reminders list, limit_set + undo
// - Item C: local query_data with ZERO AI calls, advice labelled "Salah"
// - Item D: source='text' preserved, employee mode + owner PIN lock, supplier price comparison, undo stock_events/price_history
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { app } from '../src/app';
import { handleMessage } from '../src/services/pipeline';
import { createScanBillRoute } from '../src/routes/scan-bill';
import { resetAllStores } from '../src/services/store';

process.env.DATA_MODE = 'demo';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';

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

describe('Item C: Local data Q&A (no AI) vs Advice ("Salah")', () => {
  it('answers data questions locally without calling Ollama or Gemini', async () => {
    const res = await handleMessage(
      { shopId: 'demo-shop', userId: 'owner', text: 'sabse zyada udhaar kiska hai?' },
      {
        ollamaParse: async () => { throw new Error('Ollama must NOT be called for data Q&A'); },
        geminiParse: async () => { throw new Error('Gemini parse must NOT be called for data Q&A'); },
        geminiAdvice: async () => { throw new Error('Gemini advice must NOT be called for data Q&A'); },
      },
    );
    assert.equal(res.layerUsed, 'L1');
    assert.equal(res.action.intent, 'query_data');
    assert.match(res.reply, /Ramesh Patel/);
  });

  it('routes advice questions to Gemini and labels them "Salah"', async () => {
    const res = await handleMessage(
      { shopId: 'demo-shop', userId: 'owner', text: 'Diwali ke liye kya stock rakhu?' },
      {
        geminiAdvice: async () => ({ ok: true, answer: 'Tel, cheeni aur gift packs rakho.', latencyMs: 50 }),
      },
    );
    assert.equal(res.action.intent, 'advice');
    assert.equal(res.label, 'Salah');
    assert.equal(res.isAdvice, true);
    assert.match(res.reply, /gift packs/i);
  });
});

describe('Item B: 3-day reminder throttle & credit limits', () => {
  it('throttles repeat reminders within 3 days via /api/links/reminder and lists due customers', async () => {
    const due = await app.request('/api/links/reminders/due?shopId=demo-shop');
    assert.equal(due.status, 200);
    const dueJson = (await due.json()) as Record<string, any>;
    assert.ok(dueJson.items.length >= 1);
    assert.equal(dueJson.items[0].canSend, true);

    const first = await postJson(app, '/api/links/reminder', {
      shopId: 'demo-shop',
      partyId: 'c1',
      language: 'hinglish',
    });
    assert.equal(first.status, 200);
    assert.equal(first.data.throttled, false);
    assert.ok(first.data.url.startsWith('https://wa.me/'));
    assert.ok(first.data.upiUrl.startsWith('upi://pay?'));

    const second = await postJson(app, '/api/links/reminder', {
      shopId: 'demo-shop',
      partyId: 'c1',
      language: 'hinglish',
    });
    assert.equal(second.status, 429);
    assert.equal(second.data.throttled, true);
  });

  it('sets customer credit limit via message pipeline and supports undo', async () => {
    const setRes = await postJson(app, '/api/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'Ramesh ki limit 1500',
      source: 'text',
    });
    assert.equal(setRes.status, 200);
    assert.equal(setRes.data.action.intent, 'limit_set');
    assert.match(setRes.data.reply, /1,500/);

    const undoRes = await postJson(app, '/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    assert.equal(undoRes.status, 200);
    assert.deepEqual(undoRes.data.undone, { intent: 'limit_set' });
  });
});

describe('Item D: source="text", employee mode + owner PIN, supplier price comparison', () => {
  it('stores source="text" when typed message is sent', async () => {
    const res = await postJson(app, '/api/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'Ramesh ko 2 kilo cheeni cash',
      source: 'text',
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.envelope.source, 'text');
  });

  it('enforces employee mode server-side and requires owner PIN to turn off', async () => {
    const pinSet = await postJson(app, '/api/settings/pin', { shopId: 'demo-shop', newPin: '1234' });
    assert.equal(pinSet.status, 200);

    const on = await postJson(app, '/api/settings', { shopId: 'demo-shop', employeeMode: true });
    assert.equal(on.status, 200);
    assert.equal(on.data.settings.employeeMode, true);

    // Even when client claims owner, employee mode blocks summary & undo!
    const blockedSum = await app.request('/api/summary/daily?shopId=demo-shop&userId=owner');
    assert.equal(blockedSum.status, 403);

    const wrongOff = await postJson(app, '/api/settings', { shopId: 'demo-shop', employeeMode: false, pin: '9999' });
    assert.equal(wrongOff.status, 403);

    const okOff = await postJson(app, '/api/settings', { shopId: 'demo-shop', employeeMode: false, pin: '1234' });
    assert.equal(okOff.status, 200);
    assert.equal(okOff.data.settings.employeeMode, false);

    const allowedSum = await app.request('/api/summary/daily?shopId=demo-shop&userId=owner');
    assert.equal(allowedSum.status, 200);
  });

  it('returns supplier price comparison cheapest first', async () => {
    const res = await app.request('/api/data/price-comparison?shopId=demo-shop');
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, any>;
    const sugar = (json.items as any[]).find(i => i.itemId === 'i1');
    assert.ok(sugar);
    assert.ok(sugar.suppliers.length >= 2);
    assert.ok(sugar.suppliers[0].unitPrice <= sugar.suppliers[1].unitPrice);
  });

  it('undoes stock_signal and price_set side effects cleanly', async () => {
    const stock = await postJson(app, '/api/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'atta khatam',
      source: 'text',
    });
    assert.equal(stock.status, 200);
    assert.equal(stock.data.action.intent, 'stock_signal');
    const undoStock = await postJson(app, '/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    assert.equal(undoStock.status, 200);
    assert.deepEqual(undoStock.data.undone, { intent: 'stock_signal' });

    const price = await postJson(app, '/api/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'doodh ab 68',
      source: 'text',
    });
    assert.equal(price.status, 200);
    assert.equal(price.data.action.intent, 'price_set');
    const undoPrice = await postJson(app, '/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    assert.equal(undoPrice.status, 200);
    assert.deepEqual(undoPrice.data.undone, { intent: 'price_set' });
  });
});

describe('Item A: Smart reorder, standing orders, voice order edit, bill vs order match', () => {
  it('lists gap/khatam/standing reorder nudges and matches a scanned bill against a pending order', async () => {
    // Save a standing order for Milk every 1 day
    const st = await postJson(app, '/api/reorder/standing', {
      shopId: 'demo-shop',
      itemId: 'i9',
      qty: 5,
      unit: 'l',
      supplierId: 's1',
      everyDays: 1,
    });
    assert.equal(st.status, 200);

    // Draft a supplier order by voice, then edit it by voice
    const draft = await postJson(app, '/api/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'Sharma se 20 kilo cheeni aur 10 kilo atta mangwao',
    });
    assert.equal(draft.status, 200);
    assert.equal(draft.data.action.intent, 'order_draft');

    const edit = await postJson(app, '/api/message', {
      shopId: 'demo-shop',
      userId: 'owner',
      text: 'atta hatao',
    });
    assert.equal(edit.status, 200);
    assert.equal(edit.data.action.intent, 'order_edit');
    assert.ok(edit.data.links?.whatsapp?.startsWith('https://wa.me/'));

    // Check /api/reorder returns due nudges + standing + pending order
    const reo = await app.request('/api/reorder?shopId=demo-shop');
    assert.equal(reo.status, 200);
    const reoJson = (await reo.json()) as Record<string, any>;
    assert.ok(reoJson.due.some((d: any) => d.itemId === 'i1' && d.reason === 'gap'));
    assert.ok(reoJson.due.some((d: any) => d.itemId === 'i9' && d.reason === 'standing'));
    assert.ok(reoJson.pendingOrders.length >= 1);

    // Match scanned bill against pending order for Sharma Traders
    const billApp = new Hono();
    billApp.route('/api/scan-bill', createScanBillRoute());
    const confirm = await postJson(billApp, '/api/scan-bill/confirm', {
      shopId: 'demo-shop',
      userId: 'owner',
      supplier_name: 'Sharma Traders',
      supplier_id: 's1',
      bill_date: '2026-12-19',
      items: [{ name: 'Sugar', matchedId: 'i1', qty: 15, unit: 'kg', rate: 43, amount: 645 }],
      total: 645,
      confidence: 0.95,
    });
    assert.equal(confirm.status, 200);
    assert.ok(confirm.data.orderMatch);
    assert.equal(confirm.data.orderMatch.complete, false);
    assert.equal(confirm.data.orderMatch.qtyDiff.length, 1);
  });
});
