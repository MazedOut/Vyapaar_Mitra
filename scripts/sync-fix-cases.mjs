// OWNER: Yash (scripts). Copies the L1 fix cases (packages/core/tests/ai-fixes.json) into tests/ai-run/inputs.json
// as API cases (category "fix:<name>"), so scripts/ai-test-run.ts checks them end to end. Safe to re-run: a case is
// matched by its sentence, keeps its id, and new sentences get the next free AI-nnn id.
//   node scripts/sync-fix-cases.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixes = JSON.parse(readFileSync(resolve(root, 'packages/core/tests/ai-fixes.json'), 'utf8'));
const path = resolve(root, 'tests/ai-run/inputs.json');
const input = JSON.parse(readFileSync(path, 'utf8'));
let next = Math.max(...input.cases.map(c => Number(c.id.slice(3)))) + 1;
const lang = s => (/[\u0A80-\u0AFF]/.test(s) ? 'gujarati' : /[\u0900-\u097F]/.test(s) ? 'hindi-devanagari' : 'hinglish');
let added = 0;
for (const f of fixes) {
  // the API case: same expectations; "confirm" at L1 means L2/L3 may also save it straight away when sure
  const expect = { ...(f.intent !== undefined ? { intent: f.intent } : {}), ...(f.question ? { question: f.question } : {}),
    ...(f.party !== undefined ? { party: f.party } : {}), ...(f.newParty ? { newParty: true } : {}),
    ...(f.amount !== undefined ? { amount: f.amount } : {}), ...(f.replyIncludes ? { replyIncludes: f.replyIncludes } : {}),
    ...(f.payables === true ? { replyIncludes: 'ko dena hai, total' } : f.payables === false ? { replyIncludes: 'ka udhaar baaki hai, total' } : {}),
    ...(f.options ? { options: f.options } : {}), save: f.apiSave ?? f.save ?? 'no' };
  const existing = input.cases.find(c => c.input === f.say && c.category.startsWith('fix:'));
  if (existing) { existing.expect = expect; existing.category = `fix:${f.fix}`; continue; }
  input.cases.push({ id: `AI-${String(next++).padStart(3, '0')}`, category: `fix:${f.fix}`, lang: lang(f.say), input: f.say, expect });
  added++;
}
writeFileSync(path, JSON.stringify(input, null, 2) + '\n');
console.log(`inputs.json: ${input.cases.length} cases (${added} added)`);
