<!-- OWNER: Hardik -->
# QA regression runbook — 19 Dec 2026

Run from the Vyapaar Mitra repo root (Node >=22). New cases are synthetic, using demoMemory and isolated mock API shops. They must not be tested against any live shop. No keys are required.

## 1. Existing automated test suite (including 23 new active rows)

```powershell
npm ci
npm test
```

Expected at the tested revision: 208 core tests and 26 API tests. The cloud execution environment disallowed the tsx CLI's local IPC pipe (EPERM), so we ran the same API test files using Node's TSX import hook instead:

```powershell
npm test -w @vyapaar/core
node --import tsx --test apps/api/tests/api.test.ts apps/api/tests/integration.test.ts
```

Both underlying suites passed; the original combined wrapper did not finish because of that environment constraint. No dependencies or root scripts were changed.

## 2. Strict dataset evaluation (all 102, including 11 known failures)

The normal parser suite filters out known failing rows. For a full evaluation, run the code below exactly from the repo root; it checks the nested expected data without relying on the status field. A nonzero exit code means at least one failure, as expected until owners resolve defects. In PowerShell, save the JavaScript block to a temporary file outside the repo, then pipe it as follows (use UTF-8):

```powershell
Get-Content -Raw -Encoding UTF8 "$env:TEMP/vm-strict.js" | node --import tsx --input-type=module
```

In Bash: `node --import tsx --input-type=module < /tmp/vm-strict.js`.

```javascript
import fs from 'node:fs';
import { understand, demoMemory, Envelope, isSaved } from './packages/core/src/index.ts';
const all=JSON.parse(fs.readFileSync('data/test-sentences.json','utf8'));
function cmp(e,a,path,errors) {
  if(path.endsWith('.splits') && Array.isArray(e) && Array.isArray(a)){
    const sort=x=>[...x].sort((a,b)=>a.method.localeCompare(b.method));e=sort(e);a=sort(a);
  }
  if(Array.isArray(e)){
    if(!Array.isArray(a)||e.length!==a.length){errors.push(path+': expected '+JSON.stringify(e)+', got '+JSON.stringify(a));return;}
    e.forEach((v,i)=>cmp(v,a[i],path+'['+i+']',errors));
  } else if(e!==null&&typeof e==='object'){
    for(const [k,v] of Object.entries(e))cmp(v,a?.[k],path+'.'+k,errors);
  } else if(!Object.is(e,a))errors.push(path+': expected '+JSON.stringify(e)+', got '+JSON.stringify(a));
}
const results=[];
for(const c of all){
 const errors=[]; const memory=structuredClone(demoMemory),start=performance.now();
 try{
   const env=understand(c.say,memory);const ms=performance.now()-start;
   const checked=Envelope.safeParse(env);
   if(!checked.success)errors.push('Envelope invalid: '+checked.error.issues.map(x=>x.path.join('.')+' '+x.message).join('; '));
   const {mustNotSave,...expected}=c.expected;
   cmp(expected,env,'env',errors);
   if(mustNotSave&&isSaved(env))errors.push('Unexpected transaction intent');
   if(env.raw!==c.say||env.layer!=='L1')errors.push('raw/layer mismatch');
   if(ms>=50)errors.push('latency >= 50 ms');
   results.push({id:c.id,ms,pass:!errors.length,errors,env});
 }catch(err){results.push({id:c.id,pass:false,errors:[String(err)],ms:performance.now()-start});}
}
if(process.env.VM_RESULTS)fs.writeFileSync(process.env.VM_RESULTS,JSON.stringify(results,null,2));
for(const r of results)console.log(r.id,r.pass?'PASS':'FAIL',r.errors.join(' | '));
const sorted=results.map(r=>r.ms).sort((a,b)=>a-b);
console.log('TOTAL',results.filter(r=>r.pass).length+'/'+results.length,'median',sorted[Math.floor(sorted.length/2)].toFixed(2)+'ms','max',sorted.at(-1).toFixed(2)+'ms');
if(results.some(r=>!r.pass))process.exitCode=1;
```

Expected: 91/102 pass; remaining 11 fail (see `data/test-results.md`). Parser latency varies by machine. This isn't a microphone or production service test.

## 3. Eight additional API regression probes (TC-41–48)

Use a separate Node process. Save this JavaScript into your temporary directory as `vm-api-probe.js` then pipe as above:

```powershell
Get-Content -Raw -Encoding UTF8 "$env:TEMP/vm-api-probe.js" | node --import tsx --input-type=module
```

In Bash: `node --import tsx --input-type=module < /tmp/vm-api-probe.js`.

The probe sets DATA_MODE=demo, clears API/Supabase credentials within its own process, uses only local in-memory state, and resets stores before each case. It makes in-process Hono requests; no real financial data is touched.

```javascript
import assert from 'node:assert/strict';
import { loadEnv } from './apps/api/src/services/env.ts';
loadEnv();
Object.assign(process.env, {
  DATA_MODE: 'demo', GEMINI_API_KEY: '', GEMINI_MODEL: '',
  SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_ANON_KEY: '',
  OLLAMA_URL: 'http://127.0.0.1:1', OLLAMA_TIMEOUT_MS: '300'
});
const { app } = await import('./apps/api/src/app.ts');
const { getShopState, resetAllStores, getBalanceOf } =
  await import('./apps/api/src/services/store.ts');
const s='qa-only-shop', t='qa-other-shop', u='owner-qa';
async function post(path,body) {
  const res=await app.request(path,{method:'POST',
    headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const raw=await res.text();let data;
  try{data=JSON.parse(raw)}catch{data={text:raw}}
  return {status:res.status,data};
}
const msg=(text,shopId=s,userId=u)=>post('/api/message',{shopId,userId,text});
const conf=(confirmationId,confirmed=true,shopId=s,userId=u)=>
  post('/api/confirm',{shopId,userId,confirmationId,confirmed});
const count=(shop=s)=>getShopState(shop).auditLog.length;
let passed=0,failed=0;
async function probe(id,fn) {
  resetAllStores();
  try { await fn(); passed++;console.log(id,'PASS'); }
  catch(e){ failed++;console.error(id,'FAIL',e.message); }
}
await probe('TC-41',async()=>{
  const m=await msg('Sharma ko 5001 payment');assert.ok(m.data.confirmationId);
  const c=await conf(m.data.confirmationId,false);assert.equal(c.status,200);
  assert.equal(c.data.cancelled,true);assert.equal(count(),0);
  assert.equal((await conf(m.data.confirmationId)).status,409);assert.equal(count(),0);
});
await probe('TC-42',async()=>{
  const m=await msg('Sharma ko 5001 payment');assert.ok(m.data.confirmationId);
  assert.equal((await conf(m.data.confirmationId,true,t)).status,404);
  assert.equal(count(t),0);assert.equal(count(),0);
  assert.equal((await conf(m.data.confirmationId)).status,200);assert.equal(count(),1);
});
await probe('TC-43',async()=>{
  const a=await msg('Sharma ko 1000 payment',s,'emp-qa');
  assert.equal(a.data.needsConfirmation,false);assert.ok(a.data.saved?.id);
  const b=await msg('Sharma ko 1001 payment',s,'emp-qa');
  assert.equal(b.data.needsConfirmation,true);assert.ok(b.data.confirmationId);
  assert.equal((await conf(b.data.confirmationId,true,s,'emp-qa')).status,403);
  assert.equal(count(),1);
});
await probe('TC-44',async()=>{
  const a=await msg('Ramesh ko 1900 rupaye udhaar');assert.ok(a.data.saved?.id);
  assert.equal((await getBalanceOf(s,'c1')).balance,1900);
  const b=await msg('Ramesh ko 200 rupaye udhaar');assert.equal(b.data.needsConfirmation,true);
  assert.ok(b.data.envelope.confirmReasons.includes('over_credit_limit'));
  assert.equal((await getBalanceOf(s,'c1')).balance,1900);assert.equal(count(),1);
});
await probe('TC-45',async()=>{
  await msg('Suresh ko 2 kilo cheeni udhaar');
  assert.equal((await getBalanceOf(s,'c2')).balance,90);
  await msg('Suresh ne 25.50 diye UPI');
  assert.equal((await getBalanceOf(s,'c2')).balance,64.5);
  const a=await msg('Last wala galat tha');assert.ok(a.data.confirmationId);
  assert.equal((await getBalanceOf(s,'c2')).balance,64.5);
  await conf(a.data.confirmationId);assert.equal((await getBalanceOf(s,'c2')).balance,90);
  assert.deepEqual(getShopState(s).auditLog.map(x=>x.status),['active','undone']);
});
await probe('TC-46',async()=>{
  const a=await msg('Ramesh ko 2 kilo cheeni udhaar mat likho');
  assert.equal(count(),0,'Negated transaction audit count: '+count());
  assert.equal(a.data.saved,undefined);
});
await probe('TC-47',async()=>{
  const a=await msg('Ramesh ne 0 rupaye diye');
  assert.equal(count(),0,'Zero-payment audit count: '+count());
  assert.equal(a.data.saved,undefined);assert.ok(a.status<500);
});
await probe('TC-48',async()=>{
  const a=await msg('सुरेश ने -500 रुपये दिए');
  assert.equal(count(),0,'Negative-payment audit count: '+count()+'; amount='+a.data.action?.amount);
  assert.equal(a.data.saved,undefined);
});
console.log({passed,failed});
if(failed)process.exitCode=1;
```

Expected: TC-41–45 pass, TC-46–48 fail (unintended writes). The runner exits nonzero on failure. The existing `npm test` does not run these eight extra probes: the API owner should move them into the API regression suite after fixes.

## 4. Follow-up

- Yash: resolve or clarify parser misses and promote passing fixtures to active `intent` when fixed.
- Jaivin: enforce validation/no-write guarantees at API persistence boundary and automate TC-46–48.
- Hardik: rerun strict tests, confirm live-service/phone tests separately only with a dedicated QA shop and consent. Report current failures honestly; do not present active green count as full product accuracy.
