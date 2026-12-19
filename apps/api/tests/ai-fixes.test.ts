// OWNER: Yash. API checks for the fixes from the AI test run (reports/ai-test-*.md), with L2/L3 mocked so they are
// deterministic and offline: unknown names go to L2/L3 first, never a bare "nahi mila", never a silent write on a guess.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { demoMemory, type Envelope } from '@vyapaar/core';
import { loadEnv } from '../src/services/env';
import { metrics } from '../src/services/metrics';
import { handleMessage, type PipelineDeps } from '../src/services/pipeline';
import { L2_MAX_MS, ollamaParse } from '../src/services/ollama';
import { L2_FORMAT } from '../src/services/prompts';
import { getShopState, resetAllStores } from '../src/services/store';

loadEnv();
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.OLLAMA_URL = 'http://127.0.0.1:1';
process.env.OLLAMA_TIMEOUT_MS = '300';

beforeEach(() => {
  resetAllStores();
  metrics.reset();
});

const SHOP = 'demo-shop';
const kamla = { id: 'c4', name: 'Kamla Devi', type: 'customer' as const, isNew: false };
const env = (action: Envelope['action'], raw: string): Envelope => ({
  action, confidence: 0.92, layer: 'L3', route: action.intent === 'query_balance' ? 'answer' : 'card',
  needsConfirm: false, confirmReasons: [], raw, at: new Date().toISOString(),
});
/** L2 down, L3 answers `l3` (or fails); counts the calls. */
function layers(l3?: Envelope) {
  const calls = { l2: 0, l3: 0 };
  const deps: Partial<PipelineDeps> = {
    ollamaParse: async () => { calls.l2++; return { ok: false, reason: 'unavailable', error: 'down', latencyMs: 1, model: 'test' }; },
    geminiParse: async () => { calls.l3++; return l3 ? { ok: true, envelope: l3, latencyMs: 5 } : { ok: false, reason: 'api_error', error: '429', latencyMs: 5 }; },
    geminiAdvice: async () => ({ ok: false, answer: '', latencyMs: 1, fallbackReason: 'api_error' }),
  };
  return { calls, deps };
}
const say = (text: string, deps: Partial<PipelineDeps>) => handleMessage({ shopId: SHOP, userId: 'owner', text }, deps);

describe('unknown names: L2/L3 first, then "not found" with name buttons', () => {
  it('a known name is decided by L1 alone (no AI call)', async () => {
    const { calls, deps } = layers();
    const res = await say('Ramesh ko 200 udhaar', deps);
    assert.equal(res.layerUsed, 'L1');
    assert.deepEqual(calls, { l2: 0, l3: 0 });
    assert.ok(res.saved?.id);
  });

  it('a question about a name in no khata asks L2/L3; if they fail: "nahi mila" + the 2 closest names', async () => {
    const { calls, deps } = layers();
    const res = await say('Bablu ka kitna baaki hai', deps);
    assert.equal(calls.l2, 1);
    assert.equal(calls.l3, 1);
    assert.equal(res.action.intent, 'query_balance');
    assert.match(res.reply, /Bablu khate me nahi mila\. Kya aapka matlab .+ ya .+ hai\?/);
    assert.equal(res.options?.length, 2);
    for (const o of res.options!) {
      assert.ok(demoMemory.parties.some(p => p.id === o.partyId && p.name === o.label));
      assert.equal(o.text, `${o.label} ka kitna baaki hai`);
    }
  });

  it('a question may use L3\'s reading of the name (read-only)', async () => {
    const { deps } = layers(env({ intent: 'query_balance', party: kamla }, 'Kaku ka kitna baaki hai'));
    const res = await say('Kaku ka kitna baaki hai', deps);
    assert.equal(res.layerUsed, 'L3');
    assert.doesNotMatch(res.reply, /nahi mila/);
    assert.match(res.reply, /Kamla Devi/);
  });

  it('an entry is never written to a khata L3 only guessed: "pakka?" with the guess as the first button', async () => {
    const { deps } = layers(env({ intent: 'payment_in', party: kamla, amount: 100, splits: [{ method: 'cash', amount: 100 }] }, 'Kaku ne 100 diye'));
    const before = getShopState(SHOP).auditLog.length;
    const res = await say('Kaku ne 100 diye', deps);
    assert.equal(res.needsConfirmation, true);
    assert.ok(res.confirmationId);
    assert.equal(res.saved, undefined);
    assert.equal(getShopState(SHOP).auditLog.length, before);
    assert.equal(res.options?.[0]?.label, 'Kamla Devi');
    assert.match(res.fallbackReason ?? '', /L3:name_guess/);
    assert.match(res.reply, /Kya aapka matlab Kamla Devi/);
  });

  it('L2 and L3 down: a new name still gets L1\'s "pakka?" card, not a chat reply', async () => {
    const { deps } = layers();
    const res = await say('Tirth ko 200 udhaar', deps);
    assert.equal(res.layerUsed, 'L1');
    assert.equal(res.action.intent, 'sale');
    assert.equal(res.needsConfirmation, true);
    assert.equal(res.saved, undefined);
    assert.equal(res.options?.length, 2);
  });

  it('L3 answering "chat" does not throw away an entry L1 understood', async () => {
    const { deps } = layers(env({ intent: 'chat', text: 'Montu ne 300 diye' }, 'Montu ne 300 diye'));
    const res = await say('Montu ne 300 diye', deps);
    assert.equal(res.action.intent, 'payment_in');
    assert.equal(res.needsConfirmation, true);
  });

  it('a new name keeps its spelling ("Pappu", not "Papu")', async () => {
    const { deps } = layers();
    const res = await say('Pappu ne 500 diye', deps);
    assert.equal((res.action as any).party.name, 'Pappu');
  });
});

describe('shop-wide questions are answered from local data', () => {
  it('customers: count, total and the biggest three', async () => {
    const { calls, deps } = layers();
    const res = await say('Mujhe batao kitne saare logon se abhi udhaar lena baaki hai', deps);
    assert.deepEqual(calls, { l2: 0, l3: 0 });
    assert.match(res.reply, /^3 logon ka udhaar baaki hai, total ₹2,210\. Sabse zyada: Ramesh Patel ₹1,240, Suresh Shah ₹650, Meena Ben ₹320\./);
  });
  it('suppliers: what the shop owes', async () => {
    const { deps } = layers();
    const res = await say('kitne suppliers ko dena hai', deps);
    assert.match(res.reply, /^2 suppliers ko dena hai, total ₹22,700\./);
  });
});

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

describe('no unsafe writes: negation, promises, ₹0 and minus amounts are never saved (any layer)', () => {
  const pay = (party: any, amount: number) => ({ intent: 'payment_in' as const, party, amount, splits: [{ method: 'cash' as const, amount }] });
  const bunty = { name: 'Bunty', isNew: true };
  const unsaved = (res: any, shop = SHOP) => {
    assert.equal(res.saved, undefined);
    assert.equal(res.auditId, undefined);
    assert.equal(getShopState(shop).auditLog.filter((x: any) => x.status === 'active').length, 0);
  };
  it('L3 reading "paise nahi diye" as a ₹0 sale is not saved (seen live)', async () => {
    const { deps } = layers(env({ intent: 'sale', party: bunty, items: [], total: 0, splits: [] } as any, 'Bunty ne paise nahi diye'));
    const res = await say('Bunty ne paise nahi diye', deps);
    unsaved(res);
    assert.equal(res.needsConfirmation, false);
  });
  it('L3 reading "kal 500 dega" as a payment is not saved; a known party gets their balance', async () => {
    const { deps } = layers(env(pay({ id: 'c1', name: 'Ramesh Patel', type: 'customer', isNew: false }, 500), 'arre wo Ramesh bolta hai kal pakka 500 dega'));
    const res = await say('arre wo Ramesh bolta hai kal pakka 500 dega', deps);
    unsaved(res);
    assert.equal(res.action.intent, 'query_balance');
    assert.match(res.reply, /Ramesh Patel ka ₹1,240 baaki hai/);
  });
  it('L3 reading "nahi diye" with an amount as a payment is not saved', async () => {
    const { deps } = layers(env(pay(kamla, 200), 'Kamla aunty ne abhi tak wo 200 nahi diye'));
    const res = await say('Kamla aunty ne abhi tak wo 200 nahi diye', deps);
    unsaved(res);
  });
  for (const [text, why] of [['Suresh ne 0 rupaye diye', /₹0/], ['Meena ne -500 diye', /Minus/], ['Ramesh ko minus 200 udhaar', /Minus/], ['cheeni ka rate 0', /₹0/], ['Sharma se maal aaya 0 ka', /₹0/]] as const) {
    it(`"${text}": blocked at L1, no AI call`, async () => {
      const { calls, deps } = layers(env(pay(kamla, 500), text));
      const res = await say(text, deps);
      unsaved(res);
      assert.deepEqual(calls, { l2: 0, l3: 0 });
      assert.equal(res.blocked, true);
      assert.match(res.reply, why);
    });
  }
  it('goods given and "paise nahi diye" is still an udhaar sale', async () => {
    const { deps } = layers();
    const res = await say('Ramesh ko 2 maggi di, paise nahi diye', deps);
    assert.ok(res.saved?.id);
    assert.equal(res.action.intent, 'sale');
  });
  it('"Ramesh ne 500 diye kya?" is a question, not a payment', async () => {
    const { deps } = layers();
    const res = await say('Ramesh ne 500 diye kya?', deps);
    unsaved(res);
    assert.equal(res.action.intent, 'query_balance');
  });
});
