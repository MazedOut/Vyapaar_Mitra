#!/usr/bin/env node
// OWNER: Yash (scripts). `npm run demo`: starts the API server (:8787) and the web app (:5173) together.
// No extra dependencies. Ctrl+C stops both. Prints which data source and AI layers are live.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const isWin = process.platform === 'win32';
const colors = { api: '\x1b[36m', web: '\x1b[35m', demo: '\x1b[33m' };
const reset = '\x1b[0m';
const log = (tag, line) => console.log(`${colors[tag]}[${tag}]${reset} ${line}`);

if (!existsSync(new URL('node_modules', root))) {
  log('demo', 'node_modules missing: run `npm install` first.');
  process.exit(1);
}
if (!existsSync(new URL('.env', root)) && !existsSync(new URL('apps/api/.env', root))) {
  log('demo', 'No .env found: running with seeded demo data and no Gemini (graceful replies). See docs/DEMO.md.');
}

const procs = [];
function start(tag, args) {
  const child = spawn('npm', args, { cwd: root, shell: isWin, env: process.env });
  procs.push(child);
  const pipe = stream => {
    let buf = '';
    stream.on('data', chunk => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const l of lines) if (l.trim()) log(tag, l);
    });
  };
  pipe(child.stdout);
  pipe(child.stderr);
  child.on('exit', code => {
    log(tag, `stopped (exit ${code ?? 0})`);
    shutdown(code ?? 0);
  });
}

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const p of procs) {
    if (p.exitCode !== null) continue;
    if (isWin) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
    else p.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

start('api', ['run', 'dev', '-w', '@vyapaar/api']);
start('web', ['run', 'dev', '-w', '@vyapaar/web']);

// Tell the presenter what is live once the API answers.
const until = Date.now() + 30_000;
(async function waitForApi() {
  while (Date.now() < until && !stopping) {
    try {
      const h = await (await fetch('http://localhost:8787/api/health')).json();
      log('demo', `API ready · data: ${h.storage} · L2 Gemma: ${h.layers.l2.reachable ? 'on' : 'off (optional)'} · L3 Gemini: ${h.layers.l3.configured ? 'on' : 'off (graceful fallback)'}`);
      log('demo', 'Open http://localhost:5173 (phone on same Wi-Fi: use the Network URL above). Ctrl+C stops both.');
      return;
    } catch {
      await new Promise(r => setTimeout(r, 700));
    }
  }
})();
