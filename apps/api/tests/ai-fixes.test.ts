// OWNER: Yash. API checks for the fixes from the AI test run (reports/ai-test-*.md), with L2/L3 mocked so they are
// deterministic and offline: unknown names go to L2/L3 first, never a bare "nahi mila", never a silent write on a guess.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { demoMemory, type Envelope } from '@vyapaar/core';
import { loadEnv } from '../src/services/env';
import { metrics } from '../src/services/metrics';
import { handleMessage, type PipelineDeps } from '../src/services/pipeline';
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
