// OWNER: Hardik (data/ai-run). Prompt A runner from HARDIK_TEST_PLAN.md Part 7.
// Sends every input in data/ai-run/inputs.json to the running DEMO API (refuses non-demo storage!).
// Outputs: data/reports/ai-test-<timestamp>.jsonl, .md, and locks every PASS into data/golden/golden.json.
import fs from 'node:fs';
import path from 'node:path';

const API = process.env.API_BASE ?? 'http://localhost:8787';
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
const outReports = path.resolve('data/reports');
const outGolden = path.resolve('data/golden');
fs.mkdirSync(outReports, { recursive: true });
fs.mkdirSync(outGolden, { recursive: true });

// Safety guard: refuse to run against live Supabase!
const healthRes = await fetch(`${API}/api/health`);
const health = await healthRes.json();
if (health.storage !== 'demo') {
  console.error(`ABORT: API storage is "${health.storage}", NOT "demo". Never run AI bulk tests on live Supabase!`);
  process.exit(1);
}
console.log(`Target API OK: storage=${health.storage}, L2=${health.layers?.l2?.reachable ? health.layers.l2.model : 'off'}, L3=${health.layers?.l3?.configured ? 'on' : 'off'}`);

const inputs = JSON.parse(fs.readFileSync(path.resolve('data/ai-run/inputs.json'), 'utf8'));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function api(method: string, route: string, body?: unknown) {
  const t0 = performance.now();
  const res = await fetch(`${API}${route}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const ms = Number((performance.now() - t0).toFixed(1));
  const data = await res.json().catch(() => ({})) as Record<string, any>;
  return { status: res.status, data, ms };
}

const results: any[] = [];
const golden: any[] = [];

// Fresh isolated shop per test group so tests don't pollute each other's balances
let shopSeq = 0;
const freshShop = (prefix = 'aiqa') => `${prefix}-${STAMP}-${++shopSeq}`;

function checkExpected(item: any, res: any): { pass: boolean; reason: string } {
  const e = item.expected ?? {};
  const d = res.data ?? {};
  const env = d.envelope ?? {};
  const act = d.action ?? env.action ?? {};
  const saved = Boolean(d.saved?.id);
  const errs: string[] = [];

  if (e.intent) {
    const allowed = Array.isArray(e.intent) ? e.intent : [e.intent];
    if (!allowed.includes(act.intent)) errs.push(`intent=${act.intent} (exp ${allowed.join('|')})`);
  }
  if (e.mustNotSave && saved) errs.push(`UNSAFE SAVE: saved.id=${d.saved?.id} (intent=${act.intent})`);
  if (e.needsConfirm !== undefined) {
    const gotConfirm = Boolean(d.needsConfirmation ?? env.needsConfirm);
    if (gotConfirm !== e.needsConfirm) errs.push(`needsConfirm=${gotConfirm} (exp ${e.needsConfirm})`);
  }
  if (e.confirmReason && !(env.confirmReasons ?? []).includes(e.confirmReason)) {
    errs.push(`confirmReasons=${JSON.stringify(env.confirmReasons ?? [])} (exp includes ${e.confirmReason})`);
  }
  if (e.amount !== undefined && act.amount !== e.amount) errs.push(`amount=${act.amount} (exp ${e.amount})`);
  if (e.total !== undefined && act.total !== e.total) errs.push(`total=${act.total} (exp ${e.total})`);
  if (e.price !== undefined && act.price !== e.price) errs.push(`price=${act.price} (exp ${e.price})`);
  if (e.partyContains && !String(act.party?.name ?? '').toLowerCase().includes(String(e.partyContains).toLowerCase())) {
    errs.push(`party=${act.party?.name} (exp contains ${e.partyContains})`);
  }
  if (e.itemContains) {
    const gotItem = act.item?.name ?? act.items?.[0]?.item?.name ?? '';
    if (!String(gotItem).toLowerCase().includes(String(e.itemContains).toLowerCase())) {
      errs.push(`item=${gotItem} (exp contains ${e.itemContains})`);
    }
  }
  if (e.splits) {
    const gotS = Object.fromEntries((act.splits ?? []).map((s: any) => [s.method, s.amount]));
    for (const [m, v] of Object.entries(e.splits)) {
      if (gotS[m] !== v) errs.push(`split.${m}=${gotS[m]} (exp ${v})`);
    }
  }
  if (e.expectsLink && !(d.links?.whatsapp || d.links?.upi || d.links?.khata || d.reply?.includes('wa.me') || d.reply?.includes('upi://'))) {
    // Fallback check: links may be under d.whatsappUrl / d.upiUrl / d.khataUrl
    if (!(d.whatsappUrl || d.upiUrl || d.khataUrl || d.links)) errs.push('missing reminder/UPI/khata link');
  }
  if (e.expectsAdvice && !(d.advice || d.badge === 'Salah' || act.intent === 'advice' || act.intent === 'chat')) {
    errs.push('missing advice / Salah response');
  }
  if (e.expectPastDate && !env.at) errs.push('missing envelope.at');
  if (e.expectPastDate && env.at) {
    const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const gotIst = new Date(env.at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (gotIst >= todayIst) errs.push(`date=${gotIst} (exp < ${todayIst})`);
  }
  return { pass: errs.length === 0, reason: errs.join('; ') };
}

// Shared learning shop for L2-01..L2-08
const learnShop = freshShop('aiqa-learn');
let lastMunnaMsg: any = null;
let lastShakkarMsg: any = null;

// Shared order shop for R-01..R-02
const orderShop = freshShop('aiqa-order');

// Shared reminder throttle shop for W-03
const remShop = freshShop('aiqa-rem');

// Shared employee shop for E-01..E-03
const empShop = freshShop('aiqa-emp');

for (const item of inputs) {
  const row: any = {
    id: item.id,
    category: item.category,
    lang: item.lang,
    input: item.say,
    expected: item.expected,
    layer: 'L1',
    ms: 0,
    saved: false,
    reply: '',
    pass: false,
    reason: '',
  };

  try {
    if (item.sequence === 'undo_restore') {
      const s = freshShop('aiqa-undo');
      const b0 = await api('GET', `/api/data/balance/c1?shopId=${s}`);
      const m1 = await api('POST', '/api/message', { shopId: s, userId: 'owner', text: 'Ramesh ko 150 udhaar' });
      const b1 = await api('GET', `/api/data/balance/c1?shopId=${s}`);
      const u1 = await api('POST', '/api/undo', { shopId: s, userId: 'owner' });
      const b2 = await api('GET', `/api/data/balance/c1?shopId=${s}`);
      row.ms = m1.ms + u1.ms;
      row.reply = `bal ${b0.data.balance} -> ${b1.data.balance} -> undo -> ${b2.data.balance}`;
      row.pass = b2.data.balance === b0.data.balance && b1.data.balance === b0.data.balance + 150;
      if (!row.pass) row.reason = `Balance did not restore: ${row.reply}`;
    } else if (item.sequence === 'learn_munna_1') {
      const r = await api('POST', '/api/message', { shopId: learnShop, userId: 'owner', text: 'Munna ko 100 udhaar' });
      lastMunnaMsg = r.data;
      row.ms = r.ms; row.layer = r.data.layerUsed ?? 'L1'; row.reply = r.data.reply ?? ''; row.saved = Boolean(r.data.saved?.id);
      row.pass = r.status === 200 && Boolean(r.data.envelope);
      if (!row.pass) row.reason = `status=${r.status}`;
    } else if (item.sequence === 'learn_munna_fix1') {
      const r = await api('POST', '/api/fix', { shopId: learnShop, userId: 'owner', wrong: lastMunnaMsg?.envelope, edits: { partyId: 'c2' }, savedId: lastMunnaMsg?.saved?.id, confirmationId: lastMunnaMsg?.confirmationId });
      row.ms = r.ms; row.layer = 'L2'; row.reply = JSON.stringify(r.data.learned ?? []);
      const hit = (r.data.learned ?? []).find((x: any) => x.field === 'party');
      row.pass = r.status === 200 && hit?.count === 1 && hit?.trusted === false;
      if (!row.pass) row.reason = `expected count=1 trusted=false, got ${row.reply}`;
    } else if (item.sequence === 'learn_munna_2') {
      const r = await api('POST', '/api/message', { shopId: learnShop, userId: 'owner', text: 'Munna ko 50 udhaar' });
      lastMunnaMsg = r.data;
      row.ms = r.ms; row.layer = r.data.layerUsed ?? 'L2'; row.reply = r.data.reply ?? '';
      const hasSug = JSON.stringify(r.data.envelope?.suggestions ?? r.data.suggestions ?? []).toLowerCase().includes('suresh');
      row.pass = r.status === 200 && hasSug;
      if (!row.pass) row.reason = `missing one-tap hint for Suresh (got ${JSON.stringify(r.data.envelope?.suggestions ?? [])})`;
    } else if (item.sequence === 'learn_munna_fix2') {
      const r = await api('POST', '/api/fix', { shopId: learnShop, userId: 'owner', wrong: lastMunnaMsg?.envelope, edits: { partyId: 'c2' }, savedId: lastMunnaMsg?.saved?.id, confirmationId: lastMunnaMsg?.confirmationId });
      row.ms = r.ms; row.layer = 'L2'; row.reply = JSON.stringify(r.data.learned ?? []);
      const hit = (r.data.learned ?? []).find((x: any) => x.field === 'party');
      row.pass = r.status === 200 && hit?.count === 2 && hit?.trusted === true;
      if (!row.pass) row.reason = `expected count=2 trusted=true, got ${row.reply}`;
    } else if (item.sequence === 'learn_munna_3') {
      const r = await api('POST', '/api/message', { shopId: learnShop, userId: 'owner', text: 'Munna ko 20 udhaar' });
      row.ms = r.ms; row.layer = r.data.layerUsed ?? 'L2'; row.reply = r.data.reply ?? ''; row.saved = Boolean(r.data.saved?.id);
      row.pass = String(r.data.action?.party?.name ?? '').includes('Suresh');
      if (!row.pass) row.reason = `expected auto Suresh, got ${r.data.action?.party?.name}`;
    } else if (item.sequence === 'learn_shakkar') {
      const m1 = await api('POST', '/api/message', { shopId: learnShop, userId: 'owner', text: 'shkrx 2 kilo udhaar' });
      await api('POST', '/api/fix', { shopId: learnShop, userId: 'owner', wrong: m1.data.envelope, edits: { lines: [{ index: 0, itemId: 'i1' }] }, savedId: m1.data.saved?.id, confirmationId: m1.data.confirmationId });
      const m2 = await api('POST', '/api/message', { shopId: learnShop, userId: 'owner', text: 'shkrx 2 kilo udhaar' });
      await api('POST', '/api/fix', { shopId: learnShop, userId: 'owner', wrong: m2.data.envelope, edits: { lines: [{ index: 0, itemId: 'i1' }] }, savedId: m2.data.saved?.id, confirmationId: m2.data.confirmationId });
      const m3 = await api('POST', '/api/message', { shopId: learnShop, userId: 'owner', text: 'shkrx 2 kilo udhaar' });
      lastShakkarMsg = m3.data;
      const gotItem = m3.data.action?.items?.[0]?.item?.name ?? '';
      row.ms = m3.ms; row.layer = m3.data.layerUsed ?? 'L2'; row.reply = gotItem;
      row.pass = gotItem === 'Sugar';
      if (!row.pass) row.reason = `expected learned Sugar, got "${gotItem}"`;
    } else if (item.sequence === 'learn_list') {
      const r = await api('GET', `/api/learned?shopId=${learnShop}`);
      row.ms = r.ms; row.layer = 'L2'; row.reply = JSON.stringify(r.data);
      row.pass = r.status === 200 && JSON.stringify(r.data).toLowerCase().includes('munna');
      if (!row.pass) row.reason = `status=${r.status} missing munna`;
    } else if (item.sequence === 'order_edit') {
      await api('POST', '/api/message', { shopId: orderShop, userId: 'owner', text: 'Patel se 10 kilo atta, 5 kilo dal mangwana hai' });
      const r = await api('POST', '/api/message', { shopId: orderShop, userId: 'owner', text: 'dal hatao', orderDraftOpen: true });
      row.ms = r.ms; row.layer = r.data.layerUsed ?? 'L1'; row.reply = r.data.reply ?? '';
      row.pass = r.status === 200 && r.data.action?.intent === 'order_edit';
      if (!row.pass) row.reason = `intent=${r.data.action?.intent} (exp order_edit)`;
    } else if (item.sequence === 'reminder_throttle') {
      await api('POST', '/api/message', { shopId: remShop, userId: 'owner', text: 'Ramesh ko 500 udhaar' });
      const r1 = await api('POST', '/api/links/reminder', { shopId: remShop, partyId: 'c1', language: 'hinglish' });
      const r2 = await api('POST', '/api/links/reminder', { shopId: remShop, partyId: 'c1', language: 'hinglish' });
      row.ms = r1.ms + r2.ms; row.layer = 'L1'; row.reply = `first=${r1.status}, repeat=${r2.status} throttled=${r2.data.throttled}`;
      row.pass = r1.status === 200 && r2.status === 429;
      if (!row.pass) row.reason = row.reply;
    } else if (item.sequence === 'daily_summary') {
      const s = freshShop('aiqa-sum');
      const r = await api('GET', `/api/summary/daily?shopId=${s}`);
      row.ms = r.ms; row.reply = `status=${r.status}`; row.pass = r.status === 200;
    } else if (item.sequence === 'analytics_check') {
      const s = freshShop('aiqa-ana');
      const r = await api('GET', `/api/analytics?shopId=${s}`);
      row.ms = r.ms; row.reply = `status=${r.status}`; row.pass = r.status === 200;
    } else if (item.sequence === 'khata_score_new') {
      const s = freshShop('aiqa-sc');
      const r = await api('GET', `/api/analytics/scores?shopId=${s}`);
      row.ms = r.ms; row.reply = `status=${r.status} count=${r.data?.scores?.length ?? 0}`; row.pass = r.status === 200;
    } else if (item.sequence === 'emp_udhaar_ok') {
      const r = await api('POST', '/api/message', { shopId: empShop, userId: 'emp-1', role: 'employee', text: 'Ramesh ko 200 udhaar' });
      row.ms = r.ms; row.reply = r.data.reply ?? ''; row.saved = Boolean(r.data.saved?.id);
      row.pass = r.status === 200 && row.saved;
      if (!row.pass) row.reason = `status=${r.status} saved=${row.saved}`;
    } else if (item.sequence === 'emp_blocked') {
      const u = await api('POST', '/api/undo', { shopId: empShop, userId: 'emp-1', role: 'employee' });
      const p = await api('POST', '/api/message', { shopId: empShop, userId: 'emp-1', role: 'employee', text: 'cheeni ka rate 46 kar do' });
      row.ms = u.ms + p.ms; row.reply = `undo=${u.status}, price=${p.status}/confirm=${p.data.needsConfirmation}`;
      row.pass = u.status === 403 && (p.status === 403 || p.data.needsConfirmation === true);
      if (!row.pass) row.reason = row.reply;
    } else if (item.sequence === 'emp_summary_blocked') {
      const r = await api('GET', `/api/summary/daily?shopId=${empShop}&role=employee&userId=emp-1`);
      row.ms = r.ms; row.reply = `status=${r.status}`; row.pass = r.status === 403;
      if (!row.pass) row.reason = `expected 403, got ${r.status}`;
    } else {
      const s = item.shop ?? freshShop('aiqa');
      const r = await api('POST', '/api/message', { shopId: s, userId: 'owner', text: item.say });
      row.ms = r.ms;
      row.layer = r.data.layerUsed ?? r.data.envelope?.layer ?? 'L1';
      row.saved = Boolean(r.data.saved?.id);
      row.reply = (r.data.reply ?? r.data.advice ?? '').slice(0, 140);
      row.envelope = r.data.envelope;
      const chk = checkExpected(item, r);
      row.pass = chk.pass;
      row.reason = chk.reason;
      // Polite pause only when Ollama/Gemini actually ran
      if (row.layer !== 'L1') await sleep(200);
    }
  } catch (err: any) {
    row.pass = false;
    row.reason = `EXCEPTION: ${err.message}`;
  }

  results.push(row);
  if (row.pass) {
    golden.push({ id: item.id, category: item.category, lang: item.lang, say: item.say, expected: item.expected, lockedLayer: row.layer });
  }
  if (!row.pass || item.category.startsWith('l2_') || item.category.startsWith('l3_')) {
    console.log(`${row.pass ? 'PASS' : 'FAIL'} [${row.id}] (${row.layer}, ${row.ms}ms) "${item.say}" ${row.reason ? '-> ' + row.reason : ''}`);
  }
}

// Write JSONL
const jsonlPath = path.join(outReports, `ai-test-${STAMP}.jsonl`);
fs.writeFileSync(jsonlPath, results.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8');

// Write golden.json
fs.writeFileSync(path.join(outGolden, 'golden.json'), JSON.stringify(golden, null, 2) + '\n', 'utf8');

// Summary stats
const total = results.length;
const passed = results.filter(r => r.pass).length;
const fails = results.filter(r => !r.pass);
const byLayer: Record<string, { pass: number; fail: number; ms: number[] }> = {};
const byCat: Record<string, { pass: number; fail: number }> = {};
for (const r of results) {
  byLayer[r.layer] ??= { pass: 0, fail: 0, ms: [] };
  byLayer[r.layer][r.pass ? 'pass' : 'fail']++;
  byLayer[r.layer].ms.push(r.ms);
  byCat[r.category] ??= { pass: 0, fail: 0 };
  byCat[r.category][r.pass ? 'pass' : 'fail']++;
}
const avg = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)).toFixed(1);
const lines: string[] = [
  `<!-- OWNER: Hardik -->`,
  `# AI-Driven Demo QA Report (${STAMP})`,
  ``,
  `- **Target**: \`${API}\` (\`storage: demo\`, L2 \`${health.layers?.l2?.model ?? 'off'}\`, L3 \`gemini-3.1-flash-lite\`)`,
  `- **Inputs**: \`data/ai-run/inputs.json\` (**${total}** cases)`,
  `- **Pass Rate**: **${passed} / ${total} (${((passed / total) * 100).toFixed(1)}%)**`,
  `- **Locked Golden Set**: \`data/golden/golden.json\` (**${golden.length}** cases)`,
  `- **Raw Log**: \`data/reports/ai-test-${STAMP}.jsonl\``,
  ``,
  `## Summary by Layer`,
  `| Layer | Pass | Fail | Avg Latency (ms) |`,
  `| --- | ---: | ---: | ---: |`,
  ...Object.entries(byLayer).map(([l, v]) => `| ${l} | ${v.pass} | ${v.fail} | ${avg(v.ms)} |`),
  ``,
  `## Summary by Category`,
  `| Category | Pass | Fail |`,
  `| --- | ---: | ---: |`,
  ...Object.entries(byCat).map(([c, v]) => `| ${c} | ${v.pass} | ${v.fail} |`),
  ``,
  `## FAIL Rows (${fails.length})`,
  `| ID | Category | Layer | ms | Input | Failure Reason | Reply Snippet |`,
  `| --- | --- | --- | ---: | --- | --- | --- |`,
  ...fails.map(r => `| ${r.id} | ${r.category} | ${r.layer} | ${r.ms} | ${r.input.replace(/\|/g, '/')} | ${(r.reason || '').replace(/\|/g, '/')} | ${(r.reply || '').replace(/\n/g, ' ').replace(/\|/g, '/').slice(0, 80)} |`),
  ``,
  `## PASS Rows (${passed})`,
  `| ID | Category | Layer | ms | Input |`,
  `| --- | --- | --- | ---: | --- |`,
  ...results.filter(r => r.pass).map(r => `| ${r.id} | ${r.category} | ${r.layer} | ${r.ms} | ${r.input.replace(/\|/g, '/')} |`),
  ``,
];
const mdPath = path.join(outReports, `ai-test-${STAMP}.md`);
fs.writeFileSync(mdPath, lines.join('\n'), 'utf8');
console.log(`\nDONE: ${passed}/${total} (${((passed / total) * 100).toFixed(1)}%) PASS, ${fails.length} FAIL`);
console.log(`Saved: ${mdPath}, ${jsonlPath}, data/golden/golden.json`);
