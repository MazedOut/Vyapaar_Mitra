// OWNER: Ananya (packages/data). End-to-end verification against live seeded Supabase DB.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { understand, learnFromCorrection } from '@vyapaar/core';
import { createSupabaseClient, createSupabaseData } from '../src/index';

function loadDotEnv(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
    if (m && !line.trimStart().startsWith('#')) out[m[1]] = m[2];
  }
  return out;
}

const env = loadDotEnv(resolve(process.cwd(), '.env'));
const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const shopId = env.VITE_SHOP_ID || '11111111-1111-4111-8111-111111111111';

assert.ok(url && anonKey && serviceKey, 'Missing SUPABASE_URL / ANON_KEY / SERVICE_ROLE_KEY in .env');

const data = createSupabaseData(url, anonKey, shopId);
const admin = createSupabaseClient(url, serviceKey);

async function run() {
  console.log('1. Testing loadMemory (10 customers, 3 suppliers, 25 items)...');
  const mem = await data.loadMemory();
  assert.equal(mem.shopName, 'Shree Ganesh Kirana');
  assert.equal(mem.parties.filter(p => p.type === 'customer').length, 10);
  assert.equal(mem.parties.filter(p => p.type === 'supplier').length, 3);
  assert.ok(mem.items.length >= 25, `expected >= 25 items, got ${mem.items.length}`);

  console.log('2. Testing Demo Line 2 ("Ramesh ka kitna baaki?") = ₹1,240...');
  const balEnv = understand('Ramesh ka kitna baaki?', mem);
  assert.equal(balEnv.action.intent, 'query_balance');
  assert.equal(balEnv.route, 'answer');
  const rameshBal = await data.getCustomerBalance('Ramesh');
  assert.equal(rameshBal.name, 'Ramesh Patel');
  assert.equal(rameshBal.balance, 1240, `expected Ramesh due ₹1,240, got ₹${rameshBal.balance}`);
  console.log(`   ✔ Ramesh balance = ₹${rameshBal.balance}`);

  console.log('3. Testing Demo Line 1 ("Ramesh ko 2 kilo cheeni, 50 UPI baaki cash")...');
  const splitEnv = understand('Ramesh ko 2 kilo cheeni, 50 UPI baaki cash', mem);
  assert.equal(splitEnv.action.intent, 'sale');
  const splitSaved = await data.saveAction(splitEnv);
  assert.ok(splitSaved.id);
  const rameshEntries = await data.ledger(rameshBal.id, 5);
  assert.equal(rameshEntries[0].id, splitSaved.id);
  const sortedSplits = [...rameshEntries[0].splits].sort((a, b) => a.method.localeCompare(b.method));
  assert.deepEqual(sortedSplits, [
    { method: 'cash', amount: 40 },
    { method: 'upi', amount: 50 },
  ]);
  const undoSplit = await data.undoLast();
  assert.equal(undoSplit?.undoneId, splitSaved.id);
  const afterUndo = await data.balanceOf(rameshBal.id);
  assert.equal(afterUndo.balance, 1240, 'Ramesh balance restored after undo');
  console.log('   ✔ Split sale recorded & undone cleanly');

  console.log('4. Testing Demo Line 3 ("Sharma ko 12000 payment")...');
  const sharmaBefore = await data.getCustomerBalance('Sharma Traders');
  assert.equal(sharmaBefore.balance, 14500);
  const payOutEnv = understand('Sharma ko 12000 payment', mem);
  assert.equal(payOutEnv.action.intent, 'payment_out');
  assert.equal(payOutEnv.needsConfirm, true);
  const payOutSaved = await data.saveAction(payOutEnv);
  const sharmaAfter = await data.getCustomerBalance('Sharma Traders');
  assert.equal(sharmaAfter.balance, 2500);
  await data.undoLast();
  const sharmaRestored = await data.getCustomerBalance('Sharma Traders');
  assert.equal(sharmaRestored.balance, 14500);
  console.log(`   ✔ ₹12,000 supplier payment tested (14,500 -> 2,500 -> restored to ${sharmaRestored.balance})`);

  console.log('5. Testing credit sale, payment received, purchase, mark khatam, update price, supplier order, alias, daily summary...');
  const sugar = mem.items.find(i => i.name === 'Sugar')!;
  const maggi = mem.items.find(i => i.name === 'Maggi')!;
  const patel = mem.parties.find(p => p.name === 'Patel Wholesale')!;

  const saleRes = await data.addCreditSale({
    party: { id: rameshBal.id, name: rameshBal.name, type: 'customer' },
    items: [{ item: { id: sugar.id, name: sugar.name }, qty: 2, unit: 'kg', unitPrice: 45, amount: 90 }],
    total: 90,
    raw: 'Ramesh ko 2 kilo cheeni udhaar',
  });
  assert.equal((await data.balanceOf(rameshBal.id)).balance, 1330);
  await data.undoById(saleRes.id);

  const payInRes = await data.recordPaymentReceived({
    party: { id: rameshBal.id, name: rameshBal.name, type: 'customer' },
    amount: 240,
    splits: [{ method: 'upi', amount: 140 }, { method: 'cash', amount: 100 }],
    raw: 'Ramesh ne 240 diye',
  });
  assert.equal((await data.balanceOf(rameshBal.id)).balance, 1000);
  await data.undoById(payInRes.id);

  const purRes = await data.recordPurchase({
    party: { id: patel.id, name: patel.name, type: 'supplier' },
    items: [{ item: { id: maggi.id, name: maggi.name }, qty: 1, unit: 'peti', unitPrice: 12, amount: 288 }],
    total: 288,
    raw: 'Patel se 1 peti maggi aayi 288',
  });
  assert.ok(purRes.id);
  await data.undoById(purRes.id);

  const khatamRes = await data.markKhatam({ id: maggi.id, name: maggi.name });
  assert.ok(khatamRes.id);

  const priceRes = await data.updatePrice({ id: sugar.id, name: sugar.name }, 46, 'kg', 'Cheeni aaj se 46 kilo');
  assert.ok(priceRes.id);
  // Restore demo sell price 45
  await data.updatePrice({ id: sugar.id, name: sugar.name }, 45, 'kg', 'Restore sugar 45/kg');

  const orderRes = await data.createSupplierOrder(
    { id: patel.id, name: patel.name, type: 'supplier' },
    [{ item: { id: maggi.id, name: maggi.name }, qty: 2, unit: 'peti', unitPrice: 12 }],
  );
  assert.ok(orderRes.id);
  const receivedOrderId = await data.receiveSupplierOrder(orderRes.id, 576);
  assert.equal(receivedOrderId, orderRes.id);

  const aliasOk = await data.saveMemoryAlias('party', rameshBal.id, 'ramesh ji');
  assert.equal(aliasOk, true);

  const wrongEnv = understand('Ramu ko 2 kilo cheeni udhaar', mem);
  const corr = learnFromCorrection(mem, wrongEnv, { partyId: rameshBal.id });
  if (corr && data.saveCorrection) await data.saveCorrection(corr);

  const summary = await data.dailySummary();
  assert.ok(summary.entries >= 2, `expected >= 2 entries today, got ${summary.entries}`);
  assert.ok(summary.total >= 520, `expected today total >= 520, got ${summary.total}`);

  console.log('6. Testing analytics views & my-khata token...');
  const [cycles, priceComp, monthly] = await Promise.all([
    data.getReorderCycleStats(),
    data.getSupplierPriceComparison(),
    data.getMonthlyAnalytics(),
  ]);
  assert.ok(cycles.length >= 25);
  assert.ok(priceComp.length >= 4);
  assert.ok(monthly.length >= 1);

  const token = await data.khataToken(rameshBal.id);
  const khata = await data.getKhataByToken(token);
  assert.equal(khata.party.balance, 1240);

  console.log('7. Testing RLS isolation & employee/anon delete protection...');
  const { error: delErr } = await data.client.from('parties').delete().eq('id', rameshBal.id);
  assert.ok(delErr, 'anon delete on parties must be blocked by RLS/grants');

  // Create a second isolated shop via service_role and verify anon client CANNOT see it
  const otherShopId = '99999999-9999-4999-8999-999999999999';
  await admin.from('shops').upsert({ id: otherShopId, name: 'Isolated Test Shop' });
  const { data: leakedRows } = await data.client.from('shops').select('id').eq('id', otherShopId);
  assert.equal(leakedRows?.length ?? 0, 0, 'RLS must prevent reading another shop');
  await admin.from('shops').delete().eq('id', otherShopId);

  console.log('\n✔ ALL SUPABASE VERIFICATION CHECKS PASSED!');
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
