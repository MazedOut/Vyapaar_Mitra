// OWNER: Jaivin (apps/api). Local dev server on :8787 (Vite proxies /api and /k here).
import { serve } from '@hono/node-server';
import { getConfig, loadEnv } from './services/env';
import { app } from './app';
import { configStatus } from './services/store';
import { warmOllama } from './services/ollama';

loadEnv();
const cfg = getConfig();

serve({ fetch: app.fetch, port: cfg.port }, info => {
  void configStatus().then(st => {
    if (st.missing.length) console.warn(`[setup] Missing in .env: ${st.missing.join(', ')} (see .env.example and docs/DEMO.md).`);
    if (st.storage === 'demo') console.warn(`[setup] Using demo data, not Supabase (${st.storageReason}). Entries are not saved to the database.`);
    if (st.ai.gemini === 'missing') console.warn('[setup] Gemini is off: unclear sentences and advice get offline replies.');
  });
  warmOllama(); // load Gemma now (kept 30 min) so the first unclear sentence does not time out on a cold model
  console.log(`Vyapaar Mitra API listening on http://localhost:${info.port}`);
  console.log(
    `[startup] ollama=${cfg.ollamaUrl} (${cfg.ollamaModel}) | gemini=${cfg.geminiApiKey && cfg.geminiModel ? 'configured' : 'missing-env'} | data=${cfg.dataMode === 'demo' || !cfg.supabaseUrl ? 'demo (seeded, in-memory)' : 'supabase (checking, falls back to demo)'}`,
  );
});
