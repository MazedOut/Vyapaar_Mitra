import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app';
import { issue, verify } from '../src/services/auth-tokens';
import { authStore } from '../src/services/auth-store';
import { digest } from '../src/services/auth-rate-limit';
import { page as ledgerPage, spending } from '../src/services/customer-ledger';
import { understand } from '@vyapaar/core';
import { DEMO_SHOP_ID, resetAllStores } from '../src/services/store';

process.env.DATA_MODE = 'demo';
process.env.AUTH_MODE = 'enforce';
const url = '/api/auth/';
const pin = { pin: '4321' };
const join = { invite: 'demo-c1', phoneLast4: '0001' };
const request = async (path: string, body?: object, token?: string) => app.request(path, {
  method: body ? 'POST' : 'GET',
  headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
  body: body && JSON.stringify(body),
});
async function signIn(path: string, body: object) {
  const res = await request(url + path, body);
  assert.equal(res.status, 200);
  return (await res.json() as { token: string }).token;
}

test('setup once, login and shared lockout on fifth failure', async () => {
  resetAllStores();
  assert.equal((await request(url + 'owner', pin)).status, 409);
  const token = await signIn('owner/setup', pin);
  assert.equal((await request(url + 'owner/setup', pin)).status, 409);
  assert.equal((await request(url + 'owner', pin)).status, 200);
  assert.equal((await request(url + 'me', undefined, token)).status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await request(url + 'owner', { pin: '0000' })).status, 403);
  const lock = await request(url + 'owner', { pin: '0000' });
  assert.equal(lock.status, 429);
  assert.ok(Number(lock.headers.get('Retry-After')) > 0);
  assert.equal((await request(url + 'owner', pin)).status, 429);
});
test('customer credentials, root and API aliases, owner identity and off mode', async () => {
  resetAllStores();
  const owner = await signIn('owner/setup', pin);
  assert.equal((await request(url + 'customer', { ...join, phoneLast4: '9999' })).status, 403);
  const token = await signIn('customer', join);
  for (const path of ['/message','/api/message','/confirm','/undo','/api/analytics','/api/settings','/api/data/memory','/api/customers','/api/links','/metrics','/api/transcribe','/api/scan-bill']) {
    assert.equal((await request(path, undefined, token)).status, 403);
    assert.equal((await request(path)).status, 401);
  }
  assert.equal((await request('/api/settings?shopId=other', undefined, owner).then(r => r.json()) as {hasPin:boolean}).hasPin, true);
  const r = await request('/api/settings', {shopId:'other',employeeMode:true}, owner);
  assert.equal(r.status, 200);
  assert.equal((await request('/api/analytics', undefined, owner)).status, 403);
  process.env.AUTH_MODE = 'off';
  try { assert.equal((await request('/api/settings')).status, 200); }
  finally { process.env.AUTH_MODE = 'enforce'; }
});
test('reject expired and altered sessions', async () => {
  const {token} = issue(DEMO_SHOP_ID, 'c1');
  const broken = token.slice(0, -1) + (token.endsWith('x') ? 'y' : 'x');
  assert.equal(verify(broken), undefined);
  for (const invalid of [broken, issue(DEMO_SHOP_ID, undefined, 0).token]) {
    assert.equal((await request('/api/data/memory', undefined, invalid)).status, 401);
  }
});
test('customer management, invitations, revocation, history and portal isolation', async () => {
  resetAllStores();
  const owner = await signIn('owner/setup', pin);
  const base = '/api/customers';
  const create = { name: ' Test Customer ', phone: '+91 98765 43210', creditLimit: 25 };
  const made = await request(base, create, owner);
  assert.equal(made.status, 201);
  const { id } = await made.json() as {id:string};
  for (const duplicate of [{...create, name:'Other'}, {name:'test customer',phone:'9000000000'}]) {
    assert.equal((await request(base, duplicate, owner)).status, 409);
  }
  const path = base + '/' + id;
  const { code } = await (await request(path + '/invite', {}, owner)).json() as {code:string};
  const form = {invite: code, phoneLast4:'3210'};
  const token = await signIn('customer', form);
  assert.equal((await request(url + 'customer', form)).status, 403);
  const data = await authStore();
  await data.createInvite!(id, digest('ABCDEF012345'), new Date(0).toISOString());
  assert.equal((await request(url + 'customer', {...form,invite:'ABCDEF012345'})).status, 403);
  const summary = await request('/api/me/summary?preview=c1&partyId=c1', undefined, token);
  assert.equal((await summary.json() as {partyName:string}).partyName, 'Test Customer');
  const ledger = await request('/api/me/ledger?partyId=c1', undefined, token);
  assert.deepEqual(await ledger.json(), {entries:[]});
  for (const action of ['archive','archive','restore','restore']) {
    assert.equal((await request(path + '/' + action, {}, owner)).status, 200);
    if (action === 'archive') {
      assert.equal((await request('/api/me/summary', undefined, token)).status, 401);
      const denied = await request(url + 'customer', {...form, invite:'demo-' + id});
      assert.equal((await denied.json() as {error:{code:string}}).error.code, 'ARCHIVED');
    }
  }
  await signIn('customer', {...form, invite:'demo-' + id});
  const env = understand('Ramesh ko 2 kilo cheeni udhaar', await data.loadMemory());
  const saved = await data.saveAction(env);
  await data.undoLast();
  const audit = await request(base + '/c1/history', undefined, owner);
  const page = await audit.json() as {entries:{id:string;status:string}[]};
  assert.ok(page.entries.some(e => e.id === saved.id && e.status === 'undone'));
});
test('rate limit and countdown for failed customer credentials', async () => {
  const body = { ...join, phoneLast4: '9999' };
  for (let i = 0; i < 5; i++) await request(url + 'customer', body);
  const res = await request(url + 'customer', body);
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get('Retry-After')) > 0);
});
test('session lifetimes, public endpoints, wrong shop and spoofed claims', async () => {
  resetAllStores();
  const owner = issue(DEMO_SHOP_ID);
  const customer = issue(DEMO_SHOP_ID, 'c1');
  assert.equal(owner.session.exp - owner.session.iat, 43200);
  assert.equal(customer.session.exp - customer.session.iat, 2592000);
  assert.equal((await request('/api/settings', undefined, issue('wrong').token)).status, 401);
  assert.equal((await request('/api/auth/me')).status, 401);
  assert.equal((await request('/api/auth/status')).status, 200);
  assert.equal((await request('/k/demo-c1')).status, 200);
  const message = {text:'Ramesh ka kitna baaki?', role:'employee', userId:'staff', shopId:'other'};
  const result = await request('/message', message, owner.token);
  assert.equal(result.status, 200);
  assert.match((await result.json() as {reply:string}).reply.replaceAll(',', ''), /1240/);
  for (const path of ['/message','/api/message','/confirm','/undo','/api/confirm','/api/undo','/api/settings','/api/customers','/api/fix','/api/advice','/api/bill','/api/transcribe']) {
    assert.equal((await request(path, message, customer.token)).status, 403);
  }
  const page = await request('/api/me/ledger?preview=c2&partyId=c2&limit=1', undefined, customer.token);
  const body = await page.text();
  assert.ok(body.includes('1240'));
  assert.doesNotMatch(body, /Suresh|rawText|parsed_by|audit|shopId/);
  assert.equal((await request('/api/auth/logout', {}, customer.token)).status, 200);
});
test('spending uses IST calendar months, excludes undone and separates repayments', () => {
  const now = Date.parse('2026-06-07T10:00:00Z');
  const row = { id:'one', at:'2026-05-31T19:00:00Z', kind:'sale', text:'', total:100, status:'active',
    splits:[{method:'cash' as const,amount:60},{method:'udhaar' as const,amount:40}] } as const;
  const sale = {...row,splits:[...row.splits]};
  const report = spending([sale,{...sale,status:'undone'},{...sale,at:'2025-01-01T00:00:00Z'},
    {...sale,kind:'payment_in',total:20,splits:[{method:'upi',amount:20}]}],now);
  assert.equal(report.months.length,6);
  assert.deepEqual(report.months[5],{month:'2026-06',purchases:100,payments:20});
  assert.equal(report.averageBasket,100);
  assert.equal(report.biggestPurchase,100);
  assert.equal(report.split.udhaar,40);
  const sameTime = [sale,{...sale,id:'two'}];
  const first = ledgerPage(sameTime,1,undefined,false);
  const next = ledgerPage(sameTime,1,first.before,false,first.beforeId);
  assert.equal(next.entries[0].id,'two');
});
