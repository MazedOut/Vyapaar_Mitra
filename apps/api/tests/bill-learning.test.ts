// OWNER: Jaivin (apps/api). Written by Yash's agent at the bill-ocr merge (19 Dec 2026), logged in docs/qa/BUGS.md.
// A bill-scan save is the same card as a spoken entry: "Badlo" fixes it through /api/fix (learned under the bill's
// own words), the next bill is matched by the learned word ("Sikh liya ✓"), and Undo undoes it.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { Envelope } from '@vyapaar/core';
import { loadEnv } from '../src/services/env';
import { app } from '../src/app';
import { createScanBillRoute } from '../src/routes/scan-bill';
import type { VisionCaller } from '../src/services/billOcr';
import { resetAllStores } from '../src/services/store';

loadEnv();
process.env.DATA_MODE = 'demo';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.PUBLIC_BASE_URL = '';
process.env.OLLAMA_URL = 'http://127.0.0.1:1';

// What Gemini read on the photo: the supplier's short name and its grade name for sugar, 20 freight on the total.
const OCR = {
  supplier_name: 'S.T. Pune',
  bill_date: '2026-12-18',
  items: [
    { name: 'Kristal M-30', qty: 20, unit: 'kg', rate: 44, amount: 880 },
    { name: 'Maggi', qty: 24, unit: 'pkt', rate: 12, amount: 288 },
  ],
  total: 1188,
  confidence: 0.92,
};
const vision: VisionCaller = async () => ({ ok: true, text: JSON.stringify(OCR) });
const IMAGE = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes-for-bill-learning-test-0123456789').toString('base64');

// the real app, with only the Gemini call replaced
const test = new Hono();
test.route('/api/scan-bill', createScanBillRoute({ visionCaller: vision }));
test.route('/', app);

async function call(method: 'GET' | 'POST', path: string, body?: unknown) {
  const res = await test.request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: (await res.json()) as any };
}
const balance = async (shopId: string, id: string) => (await call('GET', `/api/data/balance/${id}?shopId=${shopId}`)).data.balance as number;

/** Scan the photo and save it as the review table sends it (no edits in the table). */
async function scanAndSave(shopId: string) {
  const scan = await call('POST', '/api/scan-bill', { shopId, image: IMAGE });
  assert.equal(scan.status, 200, JSON.stringify(scan.data));
  const s = scan.data;
  const saved = await call('POST', '/api/scan-bill/confirm', {
    shopId,
    userId: 'owner',
    supplier_name: s.supplier.isNew ? s.supplier_name : s.supplier.name,
    supplier_raw: s.supplier_name,
    supplier_id: s.supplier.id,
    bill_date: s.bill_date,
    items: s.items.map((i: any) => ({ name: i.name, matchedId: i.matchedItem.id, isNew: i.isNew, qty: i.qty, unit: i.unit, rate: i.rate, amount: i.amount })),
    total: s.total,
    confidence: s.confidence,
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.ok(Envelope.safeParse(saved.data.envelope).success, 'the bill card carries a valid Envelope');
  return { scan: s, saved: saved.data };
}
const FIX = { partyId: 's1', lines: [{ index: 0, itemId: 'i1' }] }; // Sharma Traders, Sugar

beforeEach(() => resetAllStores());

describe('bill scan -> "Badlo" twice -> the next bill is understood right', () => {
  it('matchSupplier()/matchItem() learn from fixes on the bill card', async () => {
    const shop = 'bill-learn-shop';
    const sharmaBefore = await balance(shop, 's1');

    // bill 1: unknown supplier and grade name -> saved as a new supplier and a new item
    const b1 = await scanAndSave(shop);
    assert.equal(b1.scan.supplier.isNew, true);
    assert.equal(b1.scan.items[0].isNew, true);
    const line0 = b1.saved.envelope.action.items[0];
    assert.equal(line0.item.heard, 'kristal m 30', 'the bill words are kept for learning');
    assert.equal(b1.saved.envelope.action.party.heard, 's t pune');
    assert.ok(b1.saved.envelope.raw.startsWith('Bill scan: '));

    // "Badlo" on the bill card: same /api/fix as a spoken card, with the saved id
    const f1 = await call('POST', '/api/fix', { shopId: shop, userId: 'owner', wrong: b1.saved.envelope, edits: FIX, savedId: b1.saved.saved.id });
    assert.equal(f1.status, 200, JSON.stringify(f1.data));
    assert.match(f1.data.reply, /Yaad rakha/);
    assert.deepEqual(f1.data.learned.map((l: any) => [l.field, l.phrase, l.value, l.count]), [['party', 's t pune', 's1', 1], ['item', 'kristal m 30', 'i1', 1]]);
    const fixedLine = f1.data.envelope.action.items[0];
    assert.deepEqual([fixedLine.item.name, fixedLine.amount], ['Sugar', 880], 'printed amount kept, not 20 x 42');
    assert.equal(f1.data.envelope.action.total, 1188, 'printed total (with freight) kept');
    assert.equal(await balance(shop, 's1'), sharmaBefore + 1188, 'the payable moved to Sharma Traders');

    // bill 2: one fix = only a hint on the card; the hint tapped is the 2nd fix
    const b2 = await scanAndSave(shop);
    assert.equal(b2.saved.envelope.learned, undefined);
    assert.deepEqual(b2.saved.envelope.suggestions.map((s: any) => [s.field, s.value]), [['party', 's1'], ['item', 'i1']]);
    const f2 = await call('POST', '/api/fix', { shopId: shop, userId: 'owner', wrong: b2.saved.envelope, edits: FIX, savedId: b2.saved.saved.id });
    assert.equal(f2.status, 200, JSON.stringify(f2.data));
    assert.ok(f2.data.learned.every((l: any) => l.trusted), 'two identical fixes are trusted');
    assert.match(f2.data.reply, /Sikh liya/);

    // bill 3: matched by the learned words before fuzzy matching, card says "Sikh liya ✓"
    const b3 = await scanAndSave(shop);
    assert.equal(b3.scan.supplier.id, 's1');
    assert.equal(b3.scan.items[0].matchedItem.id, 'i1');
    assert.equal(b3.scan.items[0].learned, true);
    assert.deepEqual(b3.saved.envelope.learned.map((u: any) => [u.field, u.value, u.index]), [['party', 's1', undefined], ['item', 'i1', 0]]);
    assert.equal(b3.saved.envelope.action.items[0].amount, 880);
    assert.equal(await balance(shop, 's1'), sharmaBefore + 3 * 1188);

    // Undo on the bill card undoes the bill
    const undo = await call('POST', '/api/undo', { shopId: shop, userId: 'owner' });
    assert.equal(undo.status, 200, JSON.stringify(undo.data));
    assert.equal(await balance(shop, 's1'), sharmaBefore + 2 * 1188);
  });

  it("shop A's bill words never reach shop B", async () => {
    for (let i = 0; i < 2; i++) {
      const b = await scanAndSave('bill-shop-a');
      await call('POST', '/api/fix', { shopId: 'bill-shop-a', userId: 'owner', wrong: b.saved.envelope, edits: FIX, savedId: b.saved.saved.id });
    }
    assert.equal((await scanAndSave('bill-shop-a')).scan.items[0].matchedItem.id, 'i1');
    const other = await scanAndSave('bill-shop-b');
    assert.equal(other.scan.supplier.isNew, true);
    assert.equal(other.scan.items[0].isNew, true);
    assert.equal(other.saved.envelope.learned, undefined);
    assert.equal(other.saved.envelope.suggestions, undefined);
  });

  it('a supplier retyped in the review table wins; the bill words are still what a fix learns', async () => {
    const shop = 'bill-retype-shop';
    const r = await call('POST', '/api/scan-bill/confirm', {
      shopId: shop, userId: 'owner', supplier_name: 'Patel Wholesale', supplier_raw: 'S.T. Pune', bill_date: '2026-12-18',
      items: [{ name: 'Maggi', qty: 24, unit: 'pkt', rate: 12, amount: 288 }], total: 288, confidence: 0.9,
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.deepEqual([r.data.envelope.action.party.id, r.data.envelope.action.party.heard], ['s2', 's t pune']);
  });
});
