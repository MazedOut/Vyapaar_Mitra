// OWNER: Jaivin (apps/api). Comprehensive API & pipeline tests (uses Node built-in node:test — zero extra deps).
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { demoMemory, type Envelope } from '@vyapaar/core';
import { loadEnv } from '../src/services/env';
import { app } from '../src/app';
import { buildSupplierOrderDraft, buildUdhaarReminder } from '../src/services/links';
import { metrics } from '../src/services/metrics';
import { ollamaParse } from '../src/services/ollama';
import { handleMessage, parseWithLayers } from '../src/services/pipeline';
import { getShopState, resetAllStores } from '../src/services/store';
import { validateAiEnvelope } from '../src/services/validation';

// Keep unit tests deterministic and offline even when a local developer .env exists.
loadEnv();
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.OLLAMA_URL = 'http://127.0.0.1:1';
process.env.OLLAMA_TIMEOUT_MS = '300';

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
  metrics.reset();
});

describe('Vyapaar Mitra API — demo sentences & core flows', () => {
  it('handles split payment via L1, saves to DataPort, and records audit log', async () => {
    const { status, data } = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramesh ko 2 kilo cheeni, 50 UPI baaki cash',
    });

    assert.equal(status, 200);
    assert.equal(data.layerUsed, 'L1');
    assert.equal(data.needsConfirmation, false);
    assert.equal(data.action.intent, 'sale');
    assert.equal(data.action.total, 90);
    assert.deepEqual(
      data.action.splits.map((s: any) => [s.method, s.amount]),
      [
        ['upi', 50],
        ['cash', 40],
      ],
    );
    assert.ok(data.saved?.id);
    assert.ok(data.auditId);
    assert.equal(typeof data.latencyMs, 'number');

    const state = getShopState('shop-1');
    assert.equal(state.auditLog.length, 1);
    assert.equal(state.auditLog[0].status, 'active');
  });

  it('answers balance question without saving a row, and includes reminder/UPI links when balance > 0', async () => {
    // First give Ramesh ₹90 udhaar
    const sale = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramesh ko 2 kilo cheeni udhaar',
    });
    assert.equal(sale.status, 200);
    assert.equal(sale.data.saved?.id !== undefined, true);

    const beforeCount = getShopState('shop-1').auditLog.length;

    // Ask "Ramesh ka kitna baaki?"
    const bal = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramesh ka kitna baaki?',
    });
    assert.equal(bal.status, 200);
    assert.equal(bal.data.layerUsed, 'L1');
    assert.equal(bal.data.action.intent, 'query_balance');
    assert.equal(bal.data.saved, undefined);
    assert.match(bal.data.reply, /90/);
    assert.ok(bal.data.links?.whatsapp?.startsWith('https://wa.me/919800000001?text='));
    assert.ok(bal.data.links?.upi?.startsWith('upi://pay?'));
    assert.equal(getShopState('shop-1').auditLog.length, beforeCount);
  });

  it('gates ₹12,000 payment behind "pakka?" and saves only after POST /confirm', async () => {
    const res = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Sharma ko 12000 payment',
    });

    assert.equal(res.status, 200);
    assert.equal(res.data.layerUsed, 'L1');
    assert.equal(res.data.needsConfirmation, true);
    assert.match(res.data.reply, /12,000/);
    assert.match(res.data.reply.toLowerCase(), /pakka/);
    assert.equal(res.data.saved, undefined);
    assert.ok(res.data.confirmationId);
    assert.equal(getShopState('shop-1').auditLog.length, 0);

    // Owner confirms
    const confirmed = await postJson('/confirm', {
      shopId: 'shop-1',
      userId: 'owner-1',
      confirmationId: res.data.confirmationId,
      confirmed: true,
    });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.data.needsConfirmation, false);
    assert.ok(confirmed.data.saved?.id);
    assert.equal(getShopState('shop-1').auditLog.length, 1);

    // Replaying the same confirmationId must fail with 409 Conflict
    const replay = await postJson('/confirm', {
      shopId: 'shop-1',
      userId: 'owner-1',
      confirmationId: res.data.confirmationId,
      confirmed: true,
    });
    assert.equal(replay.status, 409);
  });

  it('supports undo confirmation and marks audit entry undone without deleting', async () => {
    await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramesh ko 2 kilo cheeni udhaar',
    });
    assert.equal(getShopState('shop-1').auditLog[0].status, 'active');

    const askUndo = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Last wala galat tha',
    });
    assert.equal(askUndo.data.needsConfirmation, true);
    assert.match(askUndo.data.reply.toLowerCase(), /pakka/);

    const doneUndo = await postJson('/confirm', {
      shopId: 'shop-1',
      userId: 'owner-1',
      confirmationId: askUndo.data.confirmationId,
      confirmed: true,
    });
    assert.equal(doneUndo.status, 200);
    assert.equal(getShopState('shop-1').auditLog.length, 1); // never deleted
    assert.equal(getShopState('shop-1').auditLog[0].status, 'undone');
  });

  it('reverses stock_signal / price_set on undo without touching earlier transactions', async () => {
    await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramesh ko 2 kilo cheeni udhaar',
    });
    await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Maggi khatam',
    });
    assert.equal(getShopState('shop-1').auditLog.length, 2);
    assert.equal(getShopState('shop-1').reorderList.filter(r => r.active).length, 1);

    const undoRes = await postJson('/undo', { shopId: 'shop-1', userId: 'owner-1' });
    assert.equal(undoRes.status, 200);
    assert.equal(getShopState('shop-1').auditLog[0].status, 'active'); // transaction untouched
    assert.equal(getShopState('shop-1').auditLog[1].status, 'undone'); // reorder undone
    assert.equal(getShopState('shop-1').reorderList.filter(r => r.active).length, 0);
  });

  it('builds supplier order draft with last prices and reorder list add-on suggestions', async () => {
    // Put Maggi on reorder list first
    const stock = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Maggi khatam',
    });
    assert.equal(stock.status, 200);
    assert.equal(stock.data.action.intent, 'stock_signal');

    // Now speak supplier order
    const order = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Sharma se 20 kilo cheeni aur 10 lays mangwao',
    });
    assert.equal(order.status, 200);
    assert.equal(order.data.layerUsed, 'L1');
    assert.equal(order.data.action.intent, 'order_draft');
    assert.ok(order.data.links?.whatsapp?.startsWith('https://wa.me/919800000101?text='));
    const decoded = decodeURIComponent(order.data.links.whatsapp.split('?text=')[1]);
    assert.match(decoded, /Sugar - 20 kg \(last rate: ₹42\/kg\)/);
    assert.match(decoded, /Maggi/);
    assert.equal(order.data.orderDraft.addOnSuggestions.some((x: any) => x.name === 'Maggi'), true);
  });

  it('blocks employees from undoing/deleting and viewing daily totals', async () => {
    await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramesh ko 2 kilo cheeni udhaar',
    });

    const empUndoMsg = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'emp-ravi',
      text: 'Last wala galat tha',
    });
    assert.equal(empUndoMsg.status, 200);
    assert.equal(empUndoMsg.data.blocked, true);

    const empUndoDirect = await postJson('/undo', {
      shopId: 'shop-1',
      userId: 'emp-ravi',
    });
    assert.equal(empUndoDirect.status, 403);

    const empSummary = await app.request('/summary/daily?shopId=shop-1&userId=emp-ravi');
    assert.equal(empSummary.status, 403);

    const empBig = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'emp-ravi',
      text: 'Sharma ko 1500 payment',
    });
    assert.equal(empBig.data.needsConfirmation, true);
    assert.ok(empBig.data.envelope.confirmReasons.includes('employee_limit'));
  });

  it('learns aliases via POST /correction so subsequent messages hit L1', async () => {
    const corr = await postJson('/correction', {
      shopId: 'shop-1',
      userId: 'owner-1',
      heard: 'ramu',
      correct: 'c1',
    });
    assert.equal(corr.status, 200);
    assert.equal(corr.data.learned.length, 1);

    const next = await postJson('/message', {
      shopId: 'shop-1',
      userId: 'owner-1',
      text: 'Ramu ka kitna baaki?',
    });
    assert.equal(next.status, 200);
    assert.equal(next.data.layerUsed, 'L1');
    assert.equal(next.data.action.intent, 'query_balance');
    assert.equal(next.data.action.party.id, 'c1');
  });
});

describe('Layers 2 & 3 — Ollama Gemma, Gemini Flash, validation & fallbacks', () => {
  it('validates AI JSON strictly and strips hallucinated entity IDs into new_party confirmation', () => {
    const fakeAiOutput = JSON.stringify({
      action: {
        intent: 'payment_in',
        party: { id: 'evil-foreign-id', name: 'Ghost Buyer', type: 'customer' },
        amount: 250,
        splits: [{ method: 'upi', amount: 250 }],
      },
      confidence: 0.92,
      route: 'card',
    });

    const result = validateAiEnvelope(fakeAiOutput, 'Ghost ne 250 bheje', demoMemory, 'L2');
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.envelope.layer, 'L2');
      assert.equal('party' in result.envelope.action && result.envelope.action.party?.id, undefined);
      assert.equal('party' in result.envelope.action && result.envelope.action.party?.isNew, true);
      assert.equal(result.envelope.needsConfirm, true);
      assert.ok(result.envelope.confirmReasons.includes('new_party'));
    }
  });

  it('uses Layer 2 (Ollama) when L1 confidence is low and Ollama returns valid JSON', async () => {
    const validL2: Envelope = {
      action: {
        intent: 'payment_in',
        party: { id: 'c2', name: 'Suresh Shah', type: 'customer' },
        amount: 300,
        splits: [{ method: 'upi', amount: 200 }, { method: 'cash', amount: 100 }],
      },
      confidence: 0.91,
      layer: 'L2',
      route: 'card',
      needsConfirm: false,
      confirmReasons: [],
      raw: 'fuzzy suresh msg',
    };

    const mockOllamaFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: { content: JSON.stringify(validL2) } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });

    const l2Res = await ollamaParse('fuzzy suresh msg', demoMemory, { fetchImpl: mockOllamaFetch });
    assert.equal(l2Res.ok, true);
    if (l2Res.ok) {
      assert.equal(l2Res.envelope.layer, 'L2');
      assert.equal(l2Res.envelope.action.intent, 'payment_in');
    }

    const piped = await parseWithLayers('aaj thoda ajeeb bola bhai', demoMemory, {
      deps: {
        ollamaParse: async () => l2Res,
        geminiParse: async () => {
          throw new Error('should not be called when L2 succeeds');
        },
      },
    });
    assert.equal(piped.layerUsed, 'L2');
    assert.equal(piped.envelope.action.intent, 'payment_in');
  });

  it('falls back from unavailable/invalid Ollama to Gemini Flash (L3) and handles advice questions', async () => {
    const gemEnv: Envelope = {
      action: { intent: 'chat', text: 'Diwali pe kya rakhu?' },
      confidence: 0.95,
      layer: 'L3',
      route: 'l3',
      needsConfirm: false,
      confirmReasons: [],
      raw: 'Diwali pe kya rakhu?',
    };

    const res = await handleMessage(
      { shopId: 'shop-advice', userId: 'owner-1', text: 'Diwali pe kya rakhu?' },
      {
        ollamaParse: async () => ({
          ok: false,
          reason: 'unavailable',
          error: 'connection refused',
          latencyMs: 5,
          model: 'gemma4:e2b',
        }),
        geminiParse: async () => ({ ok: true, envelope: gemEnv, latencyMs: 120 }),
        geminiAdvice: async () => ({
          ok: true,
          answer: 'Bhai, Diwali pe tel, cheeni, dry fruits aur Parle-G gift packs extra rakho!',
          latencyMs: 180,
        }),
      },
    );

    assert.equal(res.layerUsed, 'L3');
    assert.equal(res.action.intent, 'advice');
    assert.equal(res.label, 'Salah');
    assert.match(res.reply, /Diwali/);
    assert.equal(getShopState('shop-advice').auditLog.length, 0); // advice never writes to DB
  });

  it('returns friendly Hinglish fallback labelled "Salah" when Gemini is unconfigured or fails', async () => {
    const res = await postJson('/message', {
      shopId: 'shop-fallback',
      userId: 'owner-1',
      text: 'Diwali pe kya rakhu?',
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.layerUsed, 'L3');
    assert.equal(res.data.action.intent, 'advice');
    assert.equal(res.data.label, 'Salah');
    assert.match(res.data.reply, /bhai|try|puchh|rakho|sale|diwali/i);
  });
});

describe('WhatsApp/UPI links, summary, metrics, and khata security', () => {
  it('generates polite reminders in hi, gu, hinglish, and en with UPI links', () => {
    for (const lang of ['hinglish', 'hi', 'gu', 'en'] as const) {
      const rem = buildUdhaarReminder({
        memory: demoMemory,
        customerName: 'Ramesh Patel',
        phone: '9800000001',
        balance: 540,
        language: lang,
        note: 'October khata',
      });
      assert.ok(rem.url.startsWith('https://wa.me/919800000001?text='));
      assert.ok(rem.upiUrl.startsWith('upi://pay?'));
      assert.match(rem.upiUrl, /pa=ganeshkirana%40upi/);
      assert.match(rem.upiUrl, /am=540\.00/);
      assert.equal(rem.language, lang);
    }

    const draft = buildSupplierOrderDraft({
      memory: demoMemory,
      supplierName: 'Sharma Traders',
      phone: '9800000101',
      lines: [{ item: { id: 'i1', name: 'Sugar' }, qty: 20, unit: 'kg' }],
      lastPrices: { i1: 42 },
      reorderList: [{ itemId: 'i6', name: 'Maggi' }],
    });
    assert.equal(draft.totalEstimate, 840);
    assert.equal(draft.addOnSuggestions[0].name, 'Maggi');
  });

  it('tracks daily summary and metrics headline showing local L1 share', async () => {
    await postJson('/message', { shopId: 's-met', userId: 'owner', text: 'Ramesh ko 2 kilo cheeni, 50 UPI baaki cash' });
    await postJson('/message', { shopId: 's-met', userId: 'owner', text: 'Ramesh ka kitna baaki?' });
    await postJson('/message', { shopId: 's-met', userId: 'owner', text: 'Sharma ko 12000 payment' });
    await postJson('/message', { shopId: 's-met', userId: 'owner', text: 'Maggi khatam' });

    const sumRes = await app.request('/summary/daily?shopId=s-met&userId=owner');
    assert.equal(sumRes.status, 200);
    const sumJson = (await sumRes.json()) as Record<string, any>;
    assert.equal(sumJson.summary.upi, 50);
    assert.equal(sumJson.summary.cash, 40);
    assert.equal(sumJson.summary.total, 90);
    assert.equal(sumJson.metrics.l1HandledPct, 100);
    assert.match(sumJson.metrics.headline, /100% handled locally/);
  });

  it('serves backward-compatible /api/health, /api/parse-l3, /api/advice, and safe /k/:token', async () => {
    const h = await app.request('/api/health');
    assert.equal(h.status, 200);
    const hJson = (await h.json()) as Record<string, any>;
    assert.equal(hJson.ok, true);

    const p3 = await postJson('/api/parse-l3', { text: 'Ramesh ka kitna baaki?', memory: demoMemory });
    assert.equal(p3.status, 200);
    assert.equal(p3.data.action.intent, 'query_balance');

    const adv = await postJson('/api/advice', { question: 'Diwali pe kya rakhu?' });
    assert.equal(adv.status, 200);
    assert.equal(typeof adv.data.answer, 'string');

    const khataOk = await app.request('/k/demo-c1');
    assert.equal(khataOk.status, 200);
    const html = await khataOk.text();
    assert.match(html, /Ramesh Patel/);

    const khataBad = await app.request('/k/%3Cscript%3Ealert(1)%3C%2Fscript%3E');
    assert.equal(khataBad.status, 404);
  });

  it('rejects invalid input with 422 structured error shape', async () => {
    const bad = await postJson('/message', { shopId: '', userId: '', text: '' });
    assert.equal(bad.status, 422);
    assert.equal(bad.data.error.code, 'VALIDATION_ERROR');
  });
});
