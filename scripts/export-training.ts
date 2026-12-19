// OWNER: Yash (scripts). Export this shop's corrections as JSONL (phrase -> Envelope) for fine-tuning a small
// model later (Gemma). Does NOT train anything. Reads through the API, so it works on Supabase and on demo data.
//   npm run export:training                         (API on http://localhost:8787, shop demo-shop)
//   npm run export:training -- --shop demo-shop --api http://localhost:8787 --out data/training
// Output: data/training/corrections-<shop>-<date>.jsonl, one {"phrase", "envelope"} per line (git-ignored:
// it holds real customer names). Every line is checked against the core Envelope schema before writing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Envelope } from '@vyapaar/core';

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const api = arg('api', process.env.VM_API ?? 'http://localhost:8787').replace(/\/+$/, '');
const shop = arg('shop', 'demo-shop');
const outDir = resolve(root, arg('out', 'data/training'));

const fail = (msg: string): never => {
  console.error(`✖ ${msg}`);
  process.exit(1);
};

const res = await fetch(`${api}/api/data/corrections?${new URLSearchParams({ shopId: shop, format: 'jsonl' })}`).catch((e: Error) =>
  fail(`Cannot reach the API at ${api} (${e.message}). Start it with: npm run demo`),
);
if (!res.ok) {
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  fail(`${res.status}: ${body.error?.message ?? 'export failed'}`);
}
const text = await res.text();
const lines = text.split('\n').filter(Boolean);
lines.forEach((line, i) => {
  const row = JSON.parse(line) as { phrase?: unknown; envelope?: unknown };
  if (typeof row.phrase !== 'string' || !Envelope.safeParse(row.envelope).success) fail(`line ${i + 1} is not {phrase, envelope}`);
});

mkdirSync(outDir, { recursive: true });
const file = resolve(outDir, `corrections-${shop}-${new Date().toISOString().slice(0, 10)}.jsonl`);
writeFileSync(file, text);
console.log(`✔ ${lines.length} sentence(s) exported -> ${relative(root, file)}`);
