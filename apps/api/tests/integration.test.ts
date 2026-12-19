// OWNER: Jaivin (apps/api). Integration fixes from the 19 Dec audit (docs/qa/BUGS.md): Supabase persistence of
// non-money actions, khata page hides undone entries, health names missing keys, khata link in replies.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { demoMemory, type DataPort, type Envelope, type PartyBalance } from '@vyapaar/core';
import { loadEnv, parseEnvLine } from '../src/services/env';
import { app } from '../src/app';
import { getShopState, resetAllStores } from '../src/services/store';

// Offline and deterministic even when a developer .env with live keys exists.
loadEnv();
process.env.DATA_MODE = 'demo';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.PUBLIC_BASE_URL = '';
process.env.OLLAMA_URL = 'http://127.0.0.1:1';
process.env.OLLAMA_TIMEOUT_MS = '300';

async function post(path: string, body: unknown, origin = 'http://localhost') {
  const res = await app.request(`${origin}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as Record<string, any> };
}

/** A DataPort that records what the server asks Supabase to save. */
function spyPort() {
  const memory = structuredClone(demoMemory);
  const saved: Envelope[] = [];
  const reminders: { partyId: string; amount: number }[] = [];
  const bal = (id: string): PartyBalance => {
    const p = memory.parties.find(x => x.id === id)!;
    return { id, name: p.name, type: p.type, phone: p.phone, balance: 500 };
  };
  const port: DataPort & { recordReminder: (partyId: string, amount: number) => Promise<string> } = {
    async loadMemory() { return memory; },
    async saveAction(env) { saved.push(env); return { id: `tx-${saved.length}`, savedAt: new Date().toISOString() }; },
    async undoLast() { return null; },
    async balances() { return memory.parties.map(p => bal(p.id)); },
    async balanceOf(id) { return bal(id); },
    async ledger() { return []; },
    async todaySummary() { return { date: '', entries: 0, upi: 0, cash: 0, card: 0, total: 0, udhaarGiven: 0, udhaarBack: 0 }; },
    async khataToken(id) { return 'tok-' + id; },
    async recordReminder(partyId, amount) { reminders.push({ partyId, amount }); return 'r1'; },
  };
  return { port, saved, reminders, memory };
}

function useSupabaseSpy(shopId: string) {
  const spy = spyPort();
  const state = getShopState(shopId);
  state.data = spy.port;
  state.mode = 'supabase';
  state.ready = Promise.resolve();
  return spy;
}

const msg = (shopId: string, text: string, origin?: string) => post('/api/message', { shopId, userId: 'owner', text }, origin);

beforeEach(() => resetAllStores());

describe('Supabase mode saves non-money actions (were server-memory only)', () => {
  it('price_set, khatam and order drafts go through save_action; reminders are logged', async () => {
    const spy = useSupabaseSpy('shop-sb');
    await msg('shop-sb', 'cheeni aaj se 46 kilo');
    await msg('shop-sb', 'maggi khatam');
    await msg('shop-sb', 'Sharma se 20 kilo cheeni mangwao');
    const rem = await msg('shop-sb', 'Ramesh ko reminder bhejo');

    assert.deepEqual(spy.saved.map(e => e.action.intent), ['price_set', 'stock_signal', 'order_draft']);
    const price = spy.saved[0].action;
    assert.ok(price.intent === 'price_set' && price.price === 46 && price.item.id === 'i1');
    assert.deepEqual(spy.reminders, [{ partyId: 'c1', amount: 500 }]);
    assert.ok(rem.data.links?.whatsapp);
  });

  it('undoing a price change writes the old price back (nothing deleted)', async () => {
    const spy = useSupabaseSpy('shop-sb2');
    await msg('shop-sb2', 'cheeni aaj se 46 kilo');
    const res = await post('/api/undo', { shopId: 'shop-sb2', userId: 'owner' });
    assert.match(res.data.reply, /price/i);
    assert.equal(spy.saved.length, 2);
    const back = spy.saved[1].action;
    assert.ok(back.intent === 'price_set' && back.price === 45, 'restores the previous ₹45');
    assert.deepEqual(res.data.undone, { intent: 'price_set' });
  });

  it('demo data never calls save_action for those actions', async () => {
    const state = getShopState('shop-demo');
    await state.ready;
    assert.equal(state.mode, 'demo');
    const r = await msg('shop-demo', 'maggi khatam');
    assert.equal(r.status, 200);
    assert.match(r.data.reply, /reorder/i);
  });
});

describe('my-khata page (customer facing)', () => {
  it('hides undone entries but keeps active ones', async () => {
    const sale = await msg('demo-shop', 'Ramesh ko 3 kilo cheeni udhaar');
    assert.ok(sale.data.saved?.id);
    await post('/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    const page = await (await app.request('/k/demo-c1?shopId=demo-shop')).text();
    assert.match(page, /Ramesh/);
    assert.doesNotMatch(page, /Sugar 3 kg/, 'undone entry must not be shown to the customer');
    assert.match(page, /purana udhaar/, 'active opening balance entry is still listed');
  });
});

describe('setup status', () => {
  it('health names the missing keys and never echoes values', async () => {
    process.env.GEMINI_API_KEY = 'secret-test-value';
    try {
      const h = (await (await app.request('/api/health')).json()) as Record<string, any>;
      assert.equal(h.storage, 'demo');
      assert.equal(h.setup.storageReason, 'DATA_MODE=demo');
      assert.deepEqual(h.setup.missing, ['GEMINI_MODEL']);
      assert.equal(h.setup.gemini, 'missing');
      assert.doesNotMatch(JSON.stringify(h), /secret-test-value/);
    } finally {
      process.env.GEMINI_API_KEY = '';
    }
  });

  it('lists Supabase keys when DATA_MODE is auto and they are empty', async () => {
    process.env.DATA_MODE = 'auto';
    try {
      const h = (await (await app.request('/api/health')).json()) as Record<string, any>;
      assert.equal(h.storage, 'demo');
      assert.equal(h.setup.storageReason, 'keys_missing');
      assert.deepEqual(h.setup.missing, ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'GEMINI_API_KEY']);
    } finally {
      process.env.DATA_MODE = 'demo';
    }
  });
});

describe('khata link', () => {
  it('balance replies link to /k/<token> on the address the app used', async () => {
    const r = await msg('demo-shop', 'Ramesh ka kitna baaki?', 'http://192.168.1.5:5173');
    assert.match(r.data.reply, /1,240/);
    assert.equal(r.data.links?.khata, 'http://192.168.1.5:5173/k/demo-c1');
    assert.match(r.data.links?.upi ?? '', /^upi:\/\/pay\?/);
  });

  it('behind the Vite proxy the link follows the browser Origin, not the API port', async () => {
    const res = await app.request('http://localhost:8787/api/message', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://192.168.1.5:5173' },
      body: JSON.stringify({ shopId: 'demo-shop', userId: 'owner', text: 'Ramesh ka kitna baaki?' }),
    });
    const data = (await res.json()) as Record<string, any>;
    assert.equal(data.links?.khata, 'http://192.168.1.5:5173/k/demo-c1');
  });
});

describe('undo says what it undid (the app marks the right card)', () => {
  it('khatam, then a money entry, then nothing', async () => {
    await msg('demo-shop', 'maggi khatam');
    const r1 = await post('/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    assert.deepEqual(r1.data.undone, { intent: 'stock_signal' });

    const sale = await msg('demo-shop', 'Ramesh ko 2 kilo cheeni udhaar');
    assert.ok(sale.data.saved?.id, 'sale saved');
    const r2 = await post('/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    assert.deepEqual(r2.data.undone, { intent: 'sale' });

    // Seed opening balances are protected from accidental Undo (never deleted or reversed by undoLast).
    const r3 = await post('/api/undo', { shopId: 'demo-shop', userId: 'owner' });
    assert.equal(r3.data.undone, undefined, 'seed rows stay safe on undo');

    useSupabaseSpy('shop-empty'); // its undoLast() finds nothing
    const r4 = await post('/api/undo', { shopId: 'shop-empty', userId: 'owner' });
    assert.equal(r4.data.undone, undefined, 'nothing undone is not reported as undone');
    assert.match(r4.data.reply, /koi active entry nahi/);
  });
});

describe('.env parsing', () => {
  it('a copied .env.example line with only a comment is an empty key, so the app reports it missing', () => {
    assert.deepEqual(parseEnvLine('GEMINI_API_KEY=                   # aistudio.google.com -> Get API key'), ['GEMINI_API_KEY', '']);
    assert.deepEqual(parseEnvLine('SUPABASE_URL=https://x.supabase.co   # project url'), ['SUPABASE_URL', 'https://x.supabase.co']);
    assert.deepEqual(parseEnvLine('GEMINI_MODEL="model#1"'), ['GEMINI_MODEL', 'model#1']);
    assert.equal(parseEnvLine('# just a comment'), null);
  });
});
