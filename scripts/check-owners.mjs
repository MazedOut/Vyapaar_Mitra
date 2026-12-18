// OWNER: Yash. Run before every push: `npm run check-owners -- <your-name>`.
// Fails if your branch changes any file you do not own (compared with origin/main). Map: scripts/ownership.json.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const map = JSON.parse(readFileSync(new URL('./ownership.json', import.meta.url)));
const people = Object.keys(map).filter(k => !k.startsWith('_'));
const who = (process.argv[2] || '').toLowerCase();
if (!people.includes(who)) { console.error(`usage: npm run check-owners -- <${people.join('|')}>`); process.exit(2); }
const owns = (p, f) => map[p].some(x => f === x || (x.endsWith('/') && f.startsWith(x)));
const ownerOf = f => people.find(p => p !== 'yash' && owns(p, f)) ?? 'yash';
try { execSync('git fetch origin main', { stdio: 'ignore' }); }
catch { console.error('✖ Cannot fetch origin/main. Check the remote (git remote -v) and that main has been pushed once.'); process.exit(2); }
const changed = execSync('git diff --name-only origin/main...HEAD').toString().trim().split('\n').filter(Boolean);
const bad = changed.filter(f => ownerOf(f) !== who);
if (bad.length) {
  console.error(`✖ STOP: ${who} changed files owned by someone else:`);
  for (const f of bad) console.error(`   ${f}  (owner: ${ownerOf(f)})`);
  console.error('Undo with: git checkout origin/main -- <file>   then ask the owner in requests/' + who + '.md');
  process.exit(1);
}
console.log(`✔ ${changed.length} changed file(s), all owned by ${who}. Safe to push.`);
