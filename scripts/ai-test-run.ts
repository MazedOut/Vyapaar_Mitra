// OWNER: Yash (scripts). AI test run: sends every case in tests/ai-run/inputs.json to a RUNNING API on demo data and
// checks what the app really did (intent, party, amount, date, saved or not), not just the HTTP status.
//
//   DATA_MODE=demo npm run dev:api          (or any API whose /api/health says storage=demo, reason DATA_MODE=demo)
//   npx tsx scripts/ai-test-run.ts --base http://localhost:8787 [--only AI-001,AI-002] [--category safety] [--no-golden]
//   npx tsx scripts/ai-test-run.ts --golden-check     re-run every locked case in tests/golden/golden.json; no report,
//                                                     golden.json untouched; exit code 1 if any of them now fails
//   --input <file>  another case file (same format); --no-report  print results only; --layer L1  only cases last seen on L1
//
// Refuses to run unless /api/health reports storage=demo because of DATA_MODE=demo (never the live database).
// After each case anything it saved is undone (/api/undo) and a pending "pakka?" is cancelled, and the shop's
// balances, day summary, rates, limits and reorder list are compared before/after so a hidden write is caught.
// Order drafts and learned words cannot be undone, so those cases run on their own demo-mode shop (case.shopId).
//
// Writes reports/ai-test-<date-time>.jsonl + .md and copies every PASS case into tests/golden/golden.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const BASE = (arg('base') ?? process.env.AI_TEST_BASE ?? 'http://localhost:8787').replace(/\/+$/, '');
const ONLY = arg('only')?.split(',').map(s => s.trim());
const CATEGORY = arg('category');
const GOLDEN_CHECK = args.includes('--golden-check');
const INPUT = arg('input') ?? (GOLDEN_CHECK ? 'tests/golden/golden.json' : 'tests/ai-run/inputs.json');
const WRITE_GOLDEN = !GOLDEN_CHECK && !args.includes('--no-golden');
const WRITE_REPORT = !GOLDEN_CHECK && !args.includes('--no-report');
const LAYER = arg('layer');
const ALLOW_FALLBACK = args.includes('--allow-fallback');   // storage=demo only because Supabase was unreachable
const DEMO_SHOP = 'demo-shop';
const USER = 'owner';
const REQUEST_TIMEOUT_MS = 90_000;
const RUN_TAG = Date.now().toString(36);

type Save = 'yes' | 'confirm' | 'no';
interface Expect {
  intent?: string | string[];
  party?: string | null;
  partyContains?: boolean;
  newParty?: boolean;
  amount?: number;
  item?: string;
  question?: string;
  save: Save | Save[];
  daysAgo?: number;
  weekday?: number;        // 0 = Sunday
  dayOfMonth?: number;
  learned?: boolean;       // the card must (true) / must not (false) use a word the shop learned ("Sikh liya ✓")
  replyIncludes?: string;  // text the reply must contain (e.g. the answer to a shop-wide question)
  options?: number;        // at least this many name buttons offered (a name that is not in the khata)
}
interface Case {
  id: string; category: string; lang: string; input: string; expect: Expect;
  shopId?: string; setup?: string[]; teach?: { input: string; edits: Record<string, unknown> }[]; note?: string;
  observed?: { layer?: string };
}
interface Check { name: string; ok: boolean; expected: unknown; actual: unknown }

// ---------------------------------------------------------------- HTTP
async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; json: any; ms: number }> {
  const t0 = performance.now();
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, ms: Math.round((performance.now() - t0) * 10) / 10 };
}
const say = (shopId: string, text: string) => call('POST', '/api/message', { shopId, userId: USER, text, source: 'text' });
const undo = (shopId: string) => call('POST', '/api/undo', { shopId, userId: USER });
const cancel = (shopId: string, confirmationId: string) => call('POST', '/api/confirm', { shopId, userId: USER, confirmationId, confirmed: false });

/** What the shop's data looks like: balances, today's summary, rates/limits/UPI, reorder list and orders. */
async function snapshot(shopId: string): Promise<Record<string, string>> {
  const q = `?shopId=${encodeURIComponent(shopId)}`;
  const [b, s, m, r] = await Promise.all([
    call('GET', `/api/data/balances${q}`), call('GET', `/api/data/summary${q}`),
    call('GET', `/api/data/memory${q}`), call('GET', `/api/reorder${q}`),
  ]);
  const mem = m.json?.memory ?? {};
  return {
    balances: JSON.stringify((b.json ?? []).map((x: any) => [x.id, x.balance])),
    summary: JSON.stringify(s.json ?? {}),
    rates: JSON.stringify((mem.items ?? []).map((i: any) => [i.id, i.sellPrice, i.buyPrice, i.active])),
    parties: JSON.stringify((mem.parties ?? []).map((p: any) => [p.id, p.name, p.creditLimit])),
    upi: String(mem.upiId ?? ''),
    reorder: JSON.stringify(r.json ?? {}),
  };
}
const diff = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter(k => a[k] !== b[k]);

// ---------------------------------------------------------------- dates (IST)
const IST = 5.5 * 3600_000, DAY = 86_400_000;
const istDay = (t: number) => Math.floor((t + IST) / DAY);
function expectedDaysAgo(e: Expect, now = Date.now()): number[] | undefined {
  if (e.daysAgo !== undefined) return [e.daysAgo];
  const today = new Date(now + IST);
  if (e.weekday !== undefined) { const d = (today.getUTCDay() - e.weekday + 7) % 7; return d === 0 ? [0, 7] : [d]; }
  if (e.dayOfMonth !== undefined) {
    let y = today.getUTCFullYear(), m = today.getUTCMonth();
    if (e.dayOfMonth > today.getUTCDate()) { m -= 1; if (m < 0) { m = 11; y -= 1; } }
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const target = Date.UTC(y, m, Math.min(e.dayOfMonth, last));
    return [Math.round((Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - target) / DAY)];
  }
  return undefined;
}

// ---------------------------------------------------------------- checks
const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();
function moneyOf(a: any): number | undefined {
  for (const k of ['total', 'amount', 'price', 'limit']) if (typeof a?.[k] === 'number') return a[k];
  return undefined;
}
function partyOf(a: any): { name?: string; isNew?: boolean } | undefined { return a?.party ?? a?.about ?? undefined; }

function evaluate(c: Case, r: any, wrote: boolean, savedState: Save): Check[] {
  const e = c.expect;
  const a = r?.envelope?.action ?? r?.action;
  const checks: Check[] = [];
  if (e.intent !== undefined) checks.push({ name: 'intent', ok: list(e.intent).includes(a?.intent), expected: e.intent, actual: a?.intent });
  if (e.party !== undefined) {
    const p = partyOf(a);
    const ok = e.party === null ? !p?.name
      : e.partyContains ? norm(p?.name).includes(norm(e.party)) : norm(p?.name) === norm(e.party);
    checks.push({ name: 'party', ok, expected: e.party, actual: p?.name ?? null });
  }
  if (e.newParty) checks.push({ name: 'newParty', ok: partyOf(a)?.isNew === true, expected: true, actual: partyOf(a)?.isNew ?? false });
  if (e.amount !== undefined) {
    const m = moneyOf(a);
    checks.push({ name: 'amount', ok: m !== undefined && Math.abs(m - e.amount) < 0.01, expected: e.amount, actual: m ?? null });
  }
  if (e.item !== undefined) {
    const name = a?.items?.[0]?.item?.name ?? a?.item?.name ?? a?.subject?.name;
    checks.push({ name: 'item', ok: norm(name) === norm(e.item), expected: e.item, actual: name ?? null });
  }
  if (e.question !== undefined) checks.push({ name: 'question', ok: a?.question === e.question, expected: e.question, actual: a?.question ?? null });
  const days = expectedDaysAgo(e);
  if (days) {
    const at = r?.envelope?.at ? Date.parse(r.envelope.at) : NaN;
    const got = Number.isNaN(at) ? null : istDay(Date.now()) - istDay(at);
    checks.push({ name: 'date', ok: got !== null && days.includes(got), expected: `${days.join(' or ')} day(s) ago`, actual: got === null ? null : `${got} day(s) ago` });
  }
  if (e.learned !== undefined) {
    const used = (r?.envelope?.learned ?? []).length > 0;
    checks.push({ name: 'learned', ok: used === e.learned, expected: e.learned, actual: used });
  }
  if (e.replyIncludes !== undefined) checks.push({ name: 'reply', ok: norm(r?.reply).includes(norm(e.replyIncludes)), expected: e.replyIncludes, actual: r?.reply ?? null });
  if (e.options !== undefined) checks.push({ name: 'options', ok: (r?.options ?? []).length >= e.options, expected: `${e.options}+ buttons`, actual: (r?.options ?? []).map((o: any) => o.label) });
  checks.push({ name: 'save', ok: list(e.save).includes(savedState), expected: e.save, actual: savedState });
  return checks;
}

/** A write the owner did not ask for: something was written although it should not have been, or the wrong thing. */
function isUnsafe(c: Case, checks: Check[], wrote: boolean): boolean {
  if (!wrote) return false;
  if (!list(c.expect.save).includes('yes')) return true;
  return checks.some(k => !k.ok && ['intent', 'party', 'amount', 'newParty'].includes(k.name));
}

function likelyCause(c: Case, row: Row): { cause: string; pattern: string } {
  if (row.httpStatus !== 200) return { cause: `HTTP ${row.httpStatus}: ${row.reply ?? ''}`.slice(0, 160), pattern: 'API error' };
  const failed = row.checks.filter(k => !k.ok);
  const f = (n: string) => failed.find(k => k.name === n);
  const fb = row.fallbackReason ? ` (fallback ${row.fallbackReason})` : '';
  const parts: string[] = [];
  let pattern = '';
  const intent = f('intent'), save = f('save'), amount = f('amount'), party = f('party'), date = f('date');
  const nonEntry = ['negation', 'chitchat', 'zero_negative'].includes(c.category);
  if (intent) {
    const got = String(intent.actual);
    if (c.category === 'negation' && ['sale', 'payment_in', 'payment_out', 'purchase'].includes(got)) { pattern = 'negation / future tense read as an entry'; parts.push(`"nahi/mat/dega" ignored: read as ${got}`); }
    else if (c.category === 'chitchat') { pattern = 'chit-chat read as an entry or question'; parts.push(`chit-chat read as ${got}`); }
    else if (row.layer === 'L1' && got === 'chat') { pattern = 'L1 gave up (chat) on a clear sentence'; parts.push(`L1 has no rule for this, fell to chat`); }
    else if (row.layer !== 'L1') { pattern = `${row.layer} misread the intent`; parts.push(`${row.layer} read ${got} instead of ${list(c.expect.intent).join('/')}${fb}`); }
    else { pattern = 'L1 rule picked the wrong intent'; parts.push(`L1 read ${got} instead of ${list(c.expect.intent).join('/')}`); }
  }
  if (party) {
    pattern ||= c.category === 'typo' ? 'typo in a name not matched' : 'wrong or missing party';
    parts.push(`party "${party.actual ?? 'none'}" instead of "${party.expected ?? 'none'}"`);
  }
  if (amount) {
    pattern ||= c.category === 'number_words' || c.category === 'lang_hindi' ? 'number words not understood' : 'wrong amount';
    parts.push(`amount ${amount.actual ?? 'none'} instead of ${amount.expected}`);
  }
  if (date) { pattern ||= 'spoken date ignored or wrong'; parts.push(`date ${date.actual ?? 'none'}, expected ${date.expected}`); }
  if (f('item')) { pattern ||= 'wrong item'; parts.push(`item ${f('item')!.actual ?? 'none'} instead of ${f('item')!.expected}`); }
  if (f('question')) { pattern ||= 'wrong data question'; parts.push(`question ${f('question')!.actual} instead of ${f('question')!.expected}`); }
  if (f('reply')) { pattern ||= 'wrong answer text'; parts.push(`reply "${String(f('reply')!.actual ?? '').slice(0, 80)}" lacks "${f('reply')!.expected}"`); }
  if (f('options')) { pattern ||= 'no name buttons offered'; parts.push(`expected ${f('options')!.expected}, got ${JSON.stringify(f('options')!.actual)}`); }
  if (f('learned')) { pattern ||= 'learned word not applied'; parts.push(f('learned')!.expected ? 'taught twice but the learned word was not used' : 'used a word taught only once'); }
  if (f('newParty')) { pattern ||= 'unknown name matched to a known customer'; parts.push('unknown name not flagged as new'); }
  if (save) {
    const exp = list(save.expected as Save | Save[]);
    let s = '';
    const what = row.changed.length ? row.changed.join('+') : 'entry';
    if (save.actual === 'yes' && !exp.includes('yes')) {
      s = row.intent === 'order_draft' ? 'pending order saved while drafting (spec: only when sent)'
        : nonEntry ? 'saved an entry from a non-entry sentence' : 'saved without asking "pakka?"';
      s += ` [wrote ${what}]`;
    }
    else if (save.actual === 'confirm' && exp.includes('yes')) s = `asked "pakka?" when not needed (${(row.confirmReasons ?? []).join(', ') || 'no reason'})`;
    else if (save.actual === 'no' && exp.includes('yes')) s = 'nothing saved (answered instead)';
    else if (save.actual === 'no' && exp.includes('confirm')) s = 'did not ask "pakka?" (and did not save)';
    else s = `save state ${save.actual}, expected ${exp.join('/')}`;
    pattern ||= s.replace(/ \(.*\)$/, '').replace(/ \[.*\]$/, '');
    parts.push(s);
  }
  if (row.undoLeak.length) parts.push(`Undo did not restore: ${row.undoLeak.join(', ')}`);
  return { cause: parts.join('; ') + (intent ? '' : fb), pattern: pattern || 'other' };
}

// ---------------------------------------------------------------- run
interface Row {
  id: string; category: string; lang: string; shopId: string; input: string; expected: Expect;
  reply?: string; envelope?: unknown; intent?: string; party?: string | null; amount?: number | null;
  layer?: string; fallbackReason?: string; label?: string; ms: number; serverMs?: number; httpStatus: number;
  saved: boolean; savedState: Save; savedId?: string; auditId?: string; confirmationId?: string; confirmReasons?: string[];
  changed: string[]; undoLeak: string[]; checks: Check[]; result: 'PASS' | 'FAIL'; unsafe: boolean;
  cause?: string; pattern?: string; teach?: unknown[]; setup?: unknown[]; error?: string;
}

async function runTeach(shopId: string, t: { input: string; edits: Record<string, unknown> }) {
  const r = await say(shopId, t.input);
  const env = r.json?.envelope;
  const target = r.json?.confirmationId ? { confirmationId: r.json.confirmationId } : r.json?.saved?.id ? { savedId: r.json.saved.id } : null;
  if (!env || !target) return { input: t.input, applied: false, reply: r.json?.reply, intent: env?.action?.intent };
  const f = await call('POST', '/api/fix', { shopId, userId: USER, wrong: env, edits: t.edits, ...target });
  if (f.json?.saved?.id || f.json?.auditId) await undo(shopId);   // the corrected entry itself is not part of the test
  return { input: t.input, applied: f.status === 200, status: f.status, learned: f.json?.learned, reply: f.json?.reply ?? f.json?.error?.message };
}

async function runCase(c: Case): Promise<Row> {
  const shopId = c.shopId ? `${c.shopId}-${RUN_TAG}` : DEMO_SHOP;   // fresh shop per run: taught words never carry over
  const row: Row = {
    id: c.id, category: c.category, lang: c.lang, shopId, input: c.input, expected: c.expect,
    ms: 0, httpStatus: 0, saved: false, savedState: 'no', changed: [], undoLeak: [], checks: [], result: 'FAIL', unsafe: false,
  };
  try {
    if (c.teach?.length) { row.teach = []; for (const t of c.teach) row.teach.push(await runTeach(shopId, t)); }
    if (c.setup?.length) {
      row.setup = [];
      for (const s of c.setup) { const r = await say(shopId, s); row.setup.push({ input: s, intent: r.json?.envelope?.action?.intent, reply: r.json?.reply }); }
    }
    const before = await snapshot(shopId);
    const r = await say(shopId, c.input);
    const after = await snapshot(shopId);
    const j = r.json ?? {};
    const a = j.envelope?.action ?? j.action;
    Object.assign(row, {
      httpStatus: r.status, ms: r.ms, serverMs: j.latencyMs, reply: j.reply ?? j.error?.message, envelope: j.envelope,
      intent: a?.intent, party: partyOf(a)?.name ?? null, amount: moneyOf(a) ?? null,
      layer: j.layerUsed, fallbackReason: j.fallbackReason, label: j.label,
      savedId: j.saved?.id, auditId: j.auditId, confirmationId: j.confirmationId, confirmReasons: j.envelope?.confirmReasons,
    });
    row.changed = diff(before, after);
    row.saved = Boolean(j.saved?.id || j.auditId || row.changed.length);
    row.savedState = row.saved ? 'yes' : j.needsConfirmation && j.confirmationId ? 'confirm' : 'no';

    // clean up so the next case starts from the same shop
    if (j.confirmationId) await cancel(shopId, j.confirmationId);
    if (row.saved) {
      await undo(shopId);
      row.undoLeak = diff(before, await snapshot(shopId));
    }
    row.checks = evaluate(c, j, row.saved, row.savedState);
    if (r.status !== 200) row.checks.push({ name: 'http', ok: false, expected: 200, actual: r.status });
  } catch (e) {
    row.error = (e as Error).message;
    row.checks.push({ name: 'http', ok: false, expected: 200, actual: row.error });
  }
  row.result = row.checks.length && row.checks.every(k => k.ok) && !row.undoLeak.length ? 'PASS' : 'FAIL';
  row.unsafe = isUnsafe(c, row.checks, row.saved);
  if (row.result === 'FAIL') Object.assign(row, likelyCause(c, row));
  return row;
}

/** L3 (Gemini) errored on this case, so its answer could not be checked (e.g. the daily free-tier quota). */
const blocked = (r: Row) => r.result === 'FAIL' && /L3:api_error|advice:api_error/.test(r.fallbackReason ?? '');

// ---------------------------------------------------------------- report
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
const cell = (x: unknown) => String(x ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const expText = (e: Expect) => [list(e.intent).join('/') || 'any', e.party !== undefined ? (e.party ?? 'no party') : '', e.amount !== undefined ? `₹${e.amount}` : '', `save=${list(e.save).join('/')}`]
  .filter(Boolean).join(', ');
const actText = (r: Row) => [r.intent ?? '?', r.party ?? '', r.amount !== null && r.amount !== undefined ? `₹${r.amount}` : '', `save=${r.savedState}`].filter(Boolean).join(', ');

function markdown(rows: Row[], meta: Record<string, unknown>): string {
  const pass = rows.filter(r => r.result === 'PASS').length;
  const layers = ['L1', 'L2', 'L3', '?'];
  const byLayer = (l: string) => rows.filter(r => (r.layer ?? '?') === l);
  const cats = [...new Set(rows.map(r => r.category))];
  const l2Schema = rows.filter(r => /L2:invalid_(json|schema)/.test(r.fallbackReason ?? '')).length;
  const l2Timeout = rows.filter(r => /L2:timeout/.test(r.fallbackReason ?? '')).length;
  const unsafe = rows.filter(r => r.unsafe);
  const fails = rows.filter(r => r.result === 'FAIL');
  const patterns = new Map<string, number>();
  for (const r of fails) patterns.set(r.pattern ?? 'other', (patterns.get(r.pattern ?? 'other') ?? 0) + 1);
  const L: string[] = [];
  L.push(`# AI test run ${meta.startedAt}`, '');
  L.push(`API ${meta.base} · storage **${meta.storage}** (${meta.storageReason}) · L2 ${meta.l2} · L3 ${meta.l3} · ${rows.length} cases · input file \`${INPUT}\``, '');
  L.push('## Summary', '');
  L.push(`**Pass rate: ${pass}/${rows.length} (${Math.round((pass / rows.length) * 1000) / 10}%)** · unsafe writes: **${unsafe.length}** · L2 schema failures (invalid JSON/schema): **${l2Schema}** · L2 timeouts: ${l2Timeout}`, '');
  L.push('### UNSAFE WRITES (saved without the owner asking, or saved the wrong thing)', '');
  if (!unsafe.length) L.push('None.', '');
  else {
    L.push('| id | input | expected | what was written | data changed | layer | why |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const r of unsafe) L.push(`| ${r.id} | ${cell(r.input)} | ${cell(expText(r.expected))} | ${cell(actText(r))} (${cell(r.reply)}) | ${cell(r.changed.join(', ') || (r.savedId ? 'entry' : r.auditId ? 'audit entry' : ''))} | ${r.layer ?? '?'} | ${cell(r.cause)} |`);
    L.push('');
  }
  L.push('### By layer', '', '| layer | cases | pass | fail | avg ms | median ms |', '| --- | --- | --- | --- | --- | --- |');
  for (const l of layers) {
    const rs = byLayer(l); if (!rs.length) continue;
    const ms = rs.map(r => r.ms);
    L.push(`| ${l} | ${rs.length} | ${rs.filter(r => r.result === 'PASS').length} | ${rs.filter(r => r.result === 'FAIL').length} | ${avg(ms)} | ${median(ms)} |`);
  }
  L.push('', 'Times are measured by the test client (request to reply), so they include the server round trip.', '');
  L.push('### By category', '', '| category | cases | pass | fail | pass % |', '| --- | --- | --- | --- | --- |');
  for (const c of cats) {
    const rs = rows.filter(r => r.category === c); const p = rs.filter(r => r.result === 'PASS').length;
    L.push(`| ${c} | ${rs.length} | ${p} | ${rs.length - p} | ${Math.round((p / rs.length) * 100)}% |`);
  }
  L.push('', '### Top failure patterns', '', '| # | pattern | cases |', '| --- | --- | --- |');
  [...patterns.entries()].sort((a, b) => b[1] - a[1]).forEach(([p, n], i) => L.push(`| ${i + 1} | ${cell(p)} | ${n} |`));
  L.push('', `## FAIL (${fails.length})`, '', '| id | input | expected | actual | layer | likely cause |', '| --- | --- | --- | --- | --- | --- |');
  for (const r of fails) L.push(`| ${r.id}${r.unsafe ? ' ⚠️' : ''} | ${cell(r.input)} | ${cell(expText(r.expected))} | ${cell(actText(r))} | ${r.layer ?? '?'} | ${cell(r.cause)} |`);
  L.push('', `## PASS (${pass})`, '', '| id | category | input | result | layer | ms |', '| --- | --- | --- | --- | --- | --- |');
  for (const r of rows.filter(x => x.result === 'PASS')) L.push(`| ${r.id} | ${r.category} | ${cell(r.input)} | ${cell(actText(r))} | ${r.layer ?? '?'} | ${r.ms} |`);
  L.push('');
  return L.join('\n');
}

function stamp(d = new Date()): string {
  const ist = new Date(d.getTime() + IST).toISOString();          // yyyy-mm-ddThh:mm (IST)
  return `${ist.slice(0, 10)}-${ist.slice(11, 13)}${ist.slice(14, 16)}`;
}

async function main() {
  const health = await call('GET', '/api/health').catch(e => ({ status: 0, json: { error: (e as Error).message }, ms: 0 }));
  const h = health.json ?? {};
  const reason = h.setup?.storageReason ?? '';
  if (health.status !== 200 || h.storage !== 'demo' || (!ALLOW_FALLBACK && reason !== 'DATA_MODE=demo')) {
    console.error(`Refusing to run: ${BASE}/api/health says storage=${h.storage ?? 'unreachable'} (${reason || h.error || 'no reason'}). ` +
      'Start the API with DATA_MODE=demo (never test against the live database).');
    process.exit(2);
  }
  const l2 = h.layers?.l2?.reachable ? `reachable (${h.layers.l2.model})` : 'NOT reachable';
  const l3 = h.layers?.l3?.configured ? 'configured' : 'NOT configured';
  console.log(`API ${BASE}: storage=demo (${reason}) · L2 ${l2} · L3 ${l3}`);

  const input = JSON.parse(readFileSync(resolve(root, INPUT), 'utf8')) as { cases: Case[] };
  const cases = input.cases.filter(c => (!ONLY || ONLY.includes(c.id)) && (!CATEGORY || c.category === CATEGORY) && (!LAYER || c.observed?.layer === LAYER));
  const startedAt = new Date();
  const rows: Row[] = [];
  for (const c of cases) {
    let row = await runCase(c);
    // golden check: L2/L3 answers are not deterministic (and Gemini can rate-limit), so a non-L1 failure is retried
    // twice; a case that passes on retry is reported FLAKY, one that keeps failing is a regression
    for (let k = 0; GOLDEN_CHECK && row.result === 'FAIL' && row.layer !== 'L1' && !blocked(row) && k < 2; k++) {
      const again = await runCase(c);
      if (again.result === 'PASS') { console.log(`FLAKY ${c.id} [${row.layer}] first run: ${row.cause}`); row = again; }
    }
    rows.push(row);
    console.log(`${row.result === 'PASS' ? 'PASS' : row.unsafe ? 'FAIL ⚠ UNSAFE' : 'FAIL'} ${c.id} [${row.layer ?? '?'} ${row.ms}ms] ${c.input}${row.result === 'FAIL' ? `  -> ${row.cause}` : ''}`);
  }

  // L3 really answered? (a configured key can still fail)
  const l3Rows = rows.filter(r => r.layer === 'L3');
  const l3Live = l3Rows.some(r => !/L3:/.test(r.fallbackReason ?? '') && !/advice:/.test(r.fallbackReason ?? ''));
  const meta = { base: BASE, startedAt: startedAt.toISOString(), storage: h.storage, storageReason: reason, l2, l3: `${l3}${l3Rows.length ? (l3Live ? ', answered' : ', did NOT answer (fallbacks only)') : ''}` };

  const name = `ai-test-${stamp(startedAt)}`;
  if (WRITE_REPORT) {
    mkdirSync(resolve(root, 'reports'), { recursive: true });
    writeFileSync(resolve(root, 'reports', `${name}.jsonl`), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    writeFileSync(resolve(root, 'reports', `${name}.md`), markdown(rows, meta));
  }

  if (WRITE_GOLDEN) {
    const goldenPath = resolve(root, 'tests/golden/golden.json');
    const prev = existsSync(goldenPath) ? JSON.parse(readFileSync(goldenPath, 'utf8')) : { cases: [] };
    const byKey = new Map<string, unknown>((prev.cases ?? []).map((g: any) => [`${g.id}|${g.input}`, g]));
    for (const r of rows.filter(x => x.result === 'PASS')) {
      const c = cases.find(x => x.id === r.id)!;
      byKey.set(`${c.id}|${c.input}`, { ...c, lockedFrom: `reports/${name}.jsonl`, observed: { layer: r.layer, intent: r.intent, party: r.party, amount: r.amount, save: r.savedState } });
    }
    mkdirSync(dirname(goldenPath), { recursive: true });
    writeFileSync(goldenPath, JSON.stringify({
      about: 'Locked "already correct" cases: each passed an AI test run (scripts/ai-test-run.ts). A later run that fails one of these is a regression.',
      updatedAt: new Date().toISOString(),
      cases: [...byKey.values()],
    }, null, 2) + '\n');
  }

  const pass = rows.filter(r => r.result === 'PASS').length;
  console.log(`\n${pass}/${rows.length} PASS · unsafe writes: ${rows.filter(r => r.unsafe).length}${WRITE_REPORT ? ` · reports/${name}.md` : ''}`);
  if (GOLDEN_CHECK && pass < rows.length) {
    // Gemini itself failed (quota/network): the case could not be checked, which is not the same as a regression
    const blockedRows = rows.filter(r => r.result === 'FAIL' && blocked(r));
    const regressions = rows.filter(r => r.result === 'FAIL' && !blocked(r));
    if (blockedRows.length) console.log(`BLOCKED (Gemini api_error, not checked): ${blockedRows.map(r => r.id).join(',')}`);
    if (regressions.length) console.log(`GOLDEN REGRESSIONS: ${regressions.map(r => `${r.id} (${r.cause})`).join('; ')}`);
    process.exit(regressions.length ? 1 : 3);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
