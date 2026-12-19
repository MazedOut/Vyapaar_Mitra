// OWNER: Jaivin (apps/api). Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md.
// POST /api/fix + learned language end to end through the API: a sentence saved wrong -> fixed on the card twice
// -> the same sentence is understood right; shop A's words never reach shop B; export; migration missing.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Envelope, demoMemory, type DataPort, type PartyBalance } from '@vyapaar/core';
import { loadEnv } from '../src/services/env';
import { app } from '../src/app';
import { getShopState, resetAllStores } from '../src/services/store';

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

async function call(method: 'GET' | 'POST', path: string, body?: unknown) {
  const res = await app.request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data: any = text;
  try { data = JSON.parse(text); } catch { /* jsonl */ }
  return { status: res.status, data, text, type: res.headers.get('content-type') ?? '' };
}
const say = (shopId: string, text: string) => call('POST', '/api/message', { shopId, userId: 'owner', text });
const fix = (shopId: string, body: Record<string, unknown>) => call('POST', '/api/fix', { shopId, userId: 'owner', ...body });
const balance = async (shopId: string, id: string) => (await call('GET', `/api/data/balance/${id}?shopId=${shopId}`)).data.balance as number;

beforeEach(() => resetAllStores());

describe('a sentence saved wrong -> fixed twice -> understood right', () => {
  it('"Munna" (Suresh Shah\'s nickname) was saved to Meena Ben', async () => {
    const shop = 'shop-a';
    const S = 'Munna ko 200 udhaar';

    const r1 = await say(shop, S);
    assert.equal(r1.data.action.party.name, 'Meena Ben', 'wrong today');
    assert.ok(r1.data.saved?.id);
    assert.equal(await balance(shop, 'c3'), 200);

    // first fix on the saved card: entry moves to Suresh, the word is remembered (suggestion only)
    const f1 = await fix(shop, { wrong: r1.data.envelope, edits: { partyId: 'c2' }, savedId: r1.data.saved.id });
    assert.equal(f1.status, 200, JSON.stringify(f1.data));
    assert.equal(f1.data.action.party.name, 'Suresh Shah');
    assert.deepEqual(f1.data.learned.map((l: any) => [l.field, l.phrase, l.value, l.count, l.trusted]), [['party', 'muna', 'c2', 1, false]]);
    assert.match(f1.data.reply, /Yaad rakha: "muna" = Suresh Shah/);
    assert.equal(await balance(shop, 'c3'), 0, 'wrong entry undone (marked, not deleted)');
    assert.equal(await balance(shop, 'c2'), 200);

    const r2 = await say(shop, S);
    assert.equal(r2.data.action.party.name, 'Meena Ben', 'one correction does not change the parse');
    assert.deepEqual(r2.data.envelope.suggestions, [{ field: 'party', phrase: 'muna', value: 'c2', label: 'Suresh Shah' }]);

    // second identical fix (the card's one-tap suggestion) -> trusted
    const f2 = await fix(shop, { wrong: r2.data.envelope, edits: { partyId: 'c2' }, savedId: r2.data.saved.id });
    assert.deepEqual(f2.data.learned.map((l: any) => [l.count, l.trusted]), [[2, true]]);
    assert.match(f2.data.reply, /Sikh liya ✓ "muna" = Suresh Shah/);

    const r3 = await say(shop, S);
    assert.equal(r3.data.action.party.name, 'Suresh Shah', 'now understood right');
    assert.deepEqual(r3.data.envelope.learned, [{ field: 'party', phrase: 'muna', value: 'c2', label: 'Suresh Shah' }]);
    assert.equal(r3.data.envelope.suggestions, undefined);
    assert.equal(await balance(shop, 'c2'), 600);
    assert.equal(await balance(shop, 'c3'), 0);
  });

  it('learned unit and price: plain "ek doodh" is a ₹30 packet here, not a ₹66 litre', async () => {
    const shop = 'shop-price';
    for (let k = 0; k < 2; k++) {
      const r = await say(shop, 'Ramesh ko ek doodh');
      assert.deepEqual([r.data.action.items[0].unit, r.data.action.total], ['l', 66]);
      const f = await fix(shop, { wrong: r.data.envelope, edits: { lines: [{ index: 0, unit: 'pkt', amount: 30 }] }, savedId: r.data.saved.id });
      assert.equal(f.data.action.total, 30);
    }
    const now = await say(shop, 'Ramesh ko ek doodh');
    assert.deepEqual([now.data.action.items[0].unit, now.data.action.total], ['pkt', 30]);
    assert.deepEqual(now.data.envelope.learned.map((u: any) => u.label), ['pkt', '₹30/pkt']);
    assert.equal(await balance(shop, 'c1'), 90, 'two fixed ₹30 entries + the new one; the ₹66 ones are undone');
  });

  it('a card made by the AI layer (no heard words) still learns under what the owner said', async () => {
    const { parseWithLayers } = await import('../src/services/pipeline');
    const mem = structuredClone(demoMemory);
    mem.learned = [{ field: 'amount', phrase: 'dudh', value: '30/pkt', count: 1, lastUsed: '2026-12-19T00:00:00Z' }];
    const l3 = {
      action: { intent: 'sale', party: { id: 'c1', name: 'Ramesh Patel' }, items: [{ item: { id: 'i9', name: 'Milk' }, qty: 1, unit: 'pkt', unitPrice: 66, amount: 66 }], total: 66, splits: [{ method: 'udhaar', amount: 66 }] },
      confidence: 0.95, layer: 'L3', route: 'card', needsConfirm: false, confirmReasons: [], raw: 'Ramesh ko ek packet doodh',
    } as Envelope;
    const r = await parseWithLayers('Ramesh ko ek packet doodh', mem, {
      deps: { ollamaParse: async () => ({ ok: false, reason: 'off' }) as any, geminiParse: async () => ({ ok: true, envelope: l3 }) as any },
    });
    assert.equal(r.layerUsed, 'L3');
    const a = r.envelope.action as any;
    assert.equal(a.party.heard, 'ramesh');
    assert.equal(a.items[0].item.heard, 'dudh');
    assert.deepEqual(r.envelope.suggestions, [{ field: 'amount', phrase: 'dudh', value: '30/pkt', label: '₹30/pkt', index: 0 }]);
  });
});

describe('shop A never affects shop B', () => {
  it('a word trusted in shop A is unknown in shop B', async () => {
    for (let k = 0; k < 2; k++) {
      const r = await say('shop-a', 'Munna ko 200 udhaar');
      await fix('shop-a', { wrong: r.data.envelope, edits: { partyId: 'c2' }, savedId: r.data.saved.id });
    }
    assert.equal((await say('shop-a', 'Munna ko 50 udhaar')).data.action.party.name, 'Suresh Shah');
    const b = await say('shop-b', 'Munna ko 50 udhaar');
    assert.equal(b.data.action.party.name, 'Meena Ben');
    assert.equal(b.data.envelope.learned, undefined);
    assert.equal(b.data.envelope.suggestions, undefined);
    assert.deepEqual((await call('GET', '/api/data/corrections?shopId=shop-b')).data.rows, []);
  });
});

describe('"pakka?" entries can be fixed before saving', () => {
  it('the edit replaces the pending confirmation and is saved once', async () => {
    const shop = 'shop-pending';
    const r = await say(shop, 'Munna ko 6000 udhaar');
    assert.equal(r.data.needsConfirmation, true);
    const f = await fix(shop, { wrong: r.data.envelope, edits: { partyId: 'c2' }, confirmationId: r.data.confirmationId });
    assert.equal(f.status, 200);
    assert.ok(f.data.saved?.id);
    assert.equal(await balance(shop, 'c2'), 6000);
    assert.equal(await balance(shop, 'c3'), 0, 'nothing saved to the wrong customer');
    const late = await call('POST', '/api/confirm', { shopId: shop, userId: 'owner', confirmationId: r.data.confirmationId });
    assert.equal(late.status, 409, 'the old "pakka?" cannot be confirmed any more');
  });
});

describe('/api/fix validation', () => {
  it('rejects unknown ids, no-op edits and post-save edits of non-money entries', async () => {
    const r = await say('shop-v', 'Ramesh ko 2 kilo cheeni');
    assert.equal((await fix('shop-v', { wrong: r.data.envelope, edits: { partyId: 'nope' } })).status, 404);
    assert.equal((await fix('shop-v', { wrong: r.data.envelope, edits: { partyId: 'c1' } })).status, 422);
    const p = await say('shop-v', 'cheeni aaj se 46 kilo');
    const bad = await fix('shop-v', { wrong: p.data.envelope, edits: { amount: 47 }, savedId: 'x' });
    assert.equal(bad.status, 422);
    const gone = await fix('shop-v', { wrong: r.data.envelope, edits: { partyId: 'c2' }, savedId: 'not-a-real-id' });
    assert.equal(gone.status, 409);
  });
});

describe('learned list and training export', () => {
  it('GET /api/data/corrections lists the rows; ?format=jsonl gives phrase -> Envelope lines', async () => {
    const shop = 'shop-x';
    const r = await say(shop, 'Munna ko 200 udhaar');
    await fix(shop, { wrong: r.data.envelope, edits: { partyId: 'c2' }, savedId: r.data.saved.id });
    const list = await call('GET', `/api/data/corrections?shopId=${shop}`);
    assert.equal(list.data.learning, 'memory');
    assert.deepEqual(list.data.rows.map((x: any) => [x.field, x.phrase, x.label, x.count, x.trusted]), [['party', 'muna', 'Suresh Shah', 1, false]]);

    const out = await call('GET', `/api/data/corrections?shopId=${shop}&format=jsonl`);
    assert.match(out.type, /ndjson/);
    const lines = out.text.trim().split('\n').map(l => JSON.parse(l));
    assert.equal(lines.length, 1);
    assert.equal(lines[0].phrase, 'Munna ko 200 udhaar');
    assert.equal(Envelope.safeParse(lines[0].envelope).success, true);
    assert.equal(lines[0].envelope.action.party.name, 'Suresh Shah');
  });
});

describe('Supabase without migration 005', () => {
  it('the entry is still fixed; the reply and /api/health say which migration to run', async () => {
    const memory = structuredClone(demoMemory); // no `learned`: columns missing
    const saved: Envelope[] = [];
    const bal = (id: string): PartyBalance => ({ id, name: id, type: 'customer', balance: 0 });
    const port: DataPort = {
      async loadMemory() { return memory; },
      async saveAction(env) { saved.push(env); return { id: `tx-${saved.length}`, savedAt: new Date().toISOString() }; },
      async undoLast() { return null; },
      async undoById(id) { return { undoneId: id }; },
      async balances() { return []; },
      async balanceOf(id) { return bal(id); },
      async ledger() { return []; },
      async todaySummary() { return { date: '', entries: 0, upi: 0, cash: 0, card: 0, total: 0, udhaarGiven: 0, udhaarBack: 0 }; },
      async khataToken(id) { return 'tok-' + id; },
      async recordCorrection() { throw Object.assign(new Error('missing'), { code: 'MIGRATION_005_MISSING' }); },
    };
    const state = getShopState('demo-shop');
    state.data = port;
    state.mode = 'supabase';
    state.ready = Promise.resolve();

    const r = await say('demo-shop', 'Munna ko 200 udhaar');
    const f = await fix('demo-shop', { wrong: r.data.envelope, edits: { partyId: 'c2' }, savedId: r.data.saved.id });
    assert.equal(f.status, 200);
    assert.equal(f.data.learningError, 'needs_migration_005');
    assert.match(f.data.reply, /005_learning\.sql/);
    const last = saved.at(-1)!.action;
    assert.equal(last.intent === 'sale' ? last.party?.name : undefined, 'Suresh Shah');
    const h = await call('GET', '/api/health');
    assert.equal(h.data.setup.learning, 'needs_migration_005');
    assert.equal((await call('GET', '/api/data/corrections?shopId=demo-shop')).status, 409);
  });
});
