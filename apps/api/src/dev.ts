// OWNER: Jaivin (apps/api). Local dev server on :8787 (Vite proxies /api and /k here).
import { serve } from '@hono/node-server';
import { getConfig, loadEnv } from './services/env';
import { app } from './app';

loadEnv();
const cfg = getConfig();

serve({ fetch: app.fetch, port: cfg.port }, info => {
  console.log(`Vyapaar Mitra API listening on http://localhost:${info.port}`);
  console.log(
    `[startup] ollama=${cfg.ollamaUrl} (${cfg.ollamaModel}) | gemini=${cfg.geminiApiKey && cfg.geminiModel ? 'configured' : 'missing-env'} | supabase=${cfg.supabaseUrl && cfg.supabaseServiceRoleKey ? 'configured' : 'mock'}`,
  );
});
