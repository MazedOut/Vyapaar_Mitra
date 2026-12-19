// OWNER: Yash. API checks for L2 (Gemma) from the AI test run fixes, with Ollama mocked so they are deterministic and offline.
// The strict L1 parser fixes (shop-wide, unknown names, unsafe-write guards) were reverted; their tests went with them.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { demoMemory, type Envelope } from '@vyapaar/core';
import { loadEnv } from '../src/services/env';
import { metrics } from '../src/services/metrics';
import { handleMessage, type PipelineDeps } from '../src/services/pipeline';
import { L2_MAX_MS, ollamaParse } from '../src/services/ollama';
import { L2_FORMAT } from '../src/services/prompts';
import { getShopState, resetAllStores } from '../src/services/store';

describe('L2 (Gemma): constrained format, small repairs, exact errors, grounded amounts, 4 s cap', () => {
  const reply = (content: unknown, capture?: (body: any) => void, delayMs = 0): typeof fetch => async (_url, init) => {
    capture?.(JSON.parse(String(init?.body)));
    if (delayMs) await new Promise((res, rej) => { const t = setTimeout(res, delayMs); init?.signal?.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('aborted'), { name: 'TimeoutError' })); }); });
    return new Response(JSON.stringify({ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }), { status: 200 });
  };
  const ramesh = { id: 'c1', name: 'Ramesh Patel', type: 'customer' };

  // what Gemma 4B really returns now and then, and what it must become
  const outputs: [string, string, unknown, Record<string, unknown>][] = [
    ['fields beside "action" (seen live)', 'Ramesh ne 300 diye', { action: { intent: 'payment_in', party: ramesh }, items: [], total: 0, splits: [{ method: 'cash', amount: 300 }], confidence: 0.95 }, { intent: 'payment_in', amount: 300 }],
    ['amount as a string', 'Ramesh ne 300 diye', { action: { intent: 'payment_in', party: ramesh, amount: '300', splits: [{ method: 'cash', amount: '300' }] }, confidence: '0.9' }, { intent: 'payment_in', amount: 300 }],
    ['rupee sign and comma', 'Ramesh ne 1200 diye', { action: { intent: 'payment_in', party: ramesh, amount: '₹1,200', splits: [{ method: 'cash', amount: 1200 }] }, confidence: 0.9 }, { intent: 'payment_in', amount: 1200 }],
    ['flat output, no "action"', 'Ramesh ne 300 diye', { intent: 'payment_in', party: ramesh, amount: 300, splits: [{ method: 'cash', amount: 300 }], confidence: 0.9 }, { intent: 'payment_in', amount: 300 }],
    ['party as a plain string', 'Ramesh ne 300 diye', { action: { intent: 'payment_in', party: 'Ramesh Patel', amount: 300, splits: [{ method: 'cash', amount: 300 }] }, confidence: 0.9 }, { intent: 'payment_in', amount: 300 }],
    ['amount missing, total given', 'Ramesh ne 300 diye', { action: { intent: 'payment_in', party: ramesh, total: 300, splits: [{ method: 'cash', amount: 300 }] }, confidence: 0.9 }, { intent: 'payment_in', amount: 300 }],
    ['method in capitals', 'Ramesh ne 300 UPI se diye', { action: { intent: 'payment_in', party: ramesh, amount: 300, splits: [{ method: 'UPI', amount: 300 }] }, confidence: 0.9 }, { intent: 'payment_in', amount: 300 }],
    ['sale without total or items', 'Ramesh ko 200 udhaar', { action: { intent: 'sale', party: ramesh, splits: [{ method: 'udhaar', amount: 200 }] }, confidence: 0.9 }, { intent: 'sale', total: 200 }],
    ['item line with string qty and no unit', 'Ramesh ko 2 maggi udhaar', { action: { intent: 'sale', party: ramesh, items: [{ item: 'Maggi', qty: '2', amount: 28 }], splits: [{ method: 'udhaar', amount: 28 }] }, confidence: 0.9 }, { intent: 'sale', total: 28 }],
    ['chat without text', 'Diwali pe kya rakhu?', { action: { intent: 'chat' }, confidence: 0.9 }, { intent: 'chat', text: 'Diwali pe kya rakhu?' }],
    ['summary without period', 'aaj ka hisaab', { action: { intent: 'query_summary' }, confidence: 0.9 }, { intent: 'query_summary', period: 'today' }],
    ['json in code fences', 'Ramesh ne 300 diye', '```json\n{"action":{"intent":"payment_in","party":{"id":"c1","name":"Ramesh Patel"},"amount":300,"splits":[{"method":"cash","amount":300}]},"confidence":0.9}\n```', { intent: 'payment_in', amount: 300 }],
  ];
  for (const [what, text, out, want] of outputs) {
    it(`repairs: ${what}`, async () => {
      const r = await ollamaParse(text, demoMemory, { fetchImpl: reply(out) });
      assert.equal(r.ok, true, r.ok ? '' : `${r.reason}: ${r.error}`);
      if (r.ok) for (const [k, v] of Object.entries(want)) assert.equal((r.envelope.action as any)[k], v, k);
    });
  }

  it('asks Ollama for the L2 shape (format = JSON Schema) and keeps the model loaded', async () => {
    let body: any;
    await ollamaParse('Ramesh ne 300 diye', demoMemory, { fetchImpl: reply({ action: { intent: 'chat' }, confidence: 0.5 }, b => { body = b; }) });
    assert.deepEqual(body.format, L2_FORMAT);
    assert.equal(body.keep_alive, '30m');
    assert.match(body.messages[0].content, /Examples:/);
    assert.match(body.messages[0].content, /c1 Ramesh Patel/);   // the shop's own ids
  });

  it('logs the exact invalid fields', async () => {
    const warns: string[] = [];
    const orig = console.warn; console.warn = (m: string) => warns.push(m);
    try {
      const r = await ollamaParse('Ramesh ne 300 diye', demoMemory, { fetchImpl: reply({ action: { intent: 'payment_in', party: ramesh, amount: 'teen sau' }, confidence: 0.9 }) });
      assert.equal(r.ok, false);
      if (!r.ok) assert.equal(r.reason, 'invalid_schema');
    } finally { console.warn = orig; }
    assert.ok(warns.some(w => /\[ollama\] invalid_schema: action\.amount/.test(w)), warns.join('\n'));
  });

  it('an amount the owner did not say goes to L3 ("saadhe teen sau" read as 300)', async () => {
    const r = await ollamaParse('Ramesh ne 350 diye', demoMemory, { fetchImpl: reply({ action: { intent: 'payment_in', party: ramesh, amount: 300, splits: [{ method: 'cash', amount: 300 }] }, confidence: 0.95 }) });
    assert.equal(r.ok ? 'ok' : r.reason, 'ungrounded_amount');
    const priced = await ollamaParse('Ramesh ko 2 kilo cheeni udhaar', demoMemory, { fetchImpl: reply({ action: { intent: 'sale', party: ramesh, items: [{ item: { id: 'i1', name: 'Sugar' }, qty: 2, unit: 'kg', amount: 90 }], total: 90, splits: [{ method: 'udhaar', amount: 90 }] }, confidence: 0.93 }) });
    assert.equal(priced.ok, true);   // numbers said are quantities; money comes from the price list
    const invented = await ollamaParse('Chhotu ko 120 udhaar likh do', demoMemory, { fetchImpl: reply({ action: { intent: 'sale', party: { name: 'Chhotu', isNew: true }, items: [{ item: { id: 'i1', name: 'cheeni' }, qty: 120, unit: 'kg', amount: 60 }], total: 60, splits: [{ method: 'udhaar', amount: 60 }] }, confidence: 0.95 }) });
    assert.equal(invented.ok ? 'ok' : invented.reason, 'ungrounded_amount');   // seen live: an item nobody said
    const zero = await ollamaParse('Ramesh ko 0 udhaar', demoMemory, { fetchImpl: reply({ action: { intent: 'sale', party: ramesh, items: [], total: 0, splits: [] }, confidence: 0.95 }) });
    assert.equal(zero.ok ? 'ok' : zero.reason, 'ungrounded_amount');          // seen live: a ₹0 entry
  });

  it('money "in" from a supplier is not trusted from L2 (ne/ko mix-up)', async () => {
    const r = await ollamaParse('Sharma traders ko maine 2000 de diye', demoMemory, { fetchImpl: reply({ action: { intent: 'payment_in', party: { id: 's1', name: 'Sharma Traders' }, amount: 2000, splits: [{ method: 'cash', amount: 2000 }] }, confidence: 0.95 }) });
    assert.equal(r.ok ? 'ok' : r.reason, 'low_confidence');
  });

  it(`never waits longer than ${L2_MAX_MS} ms, whatever OLLAMA_TIMEOUT_MS says`, async () => {
    const t0 = Date.now();
    const r = await ollamaParse('Ramesh ne 300 diye', demoMemory, { timeoutMs: 60_000, fetchImpl: reply({ action: { intent: 'chat' }, confidence: 0.5 }, undefined, 6000) });
    assert.equal(r.ok ? 'ok' : r.reason, 'timeout');
    assert.ok(Date.now() - t0 < L2_MAX_MS + 700, `took ${Date.now() - t0} ms`);
  });
});
