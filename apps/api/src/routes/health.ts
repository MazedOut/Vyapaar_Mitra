// OWNER: Jaivin (apps/api). GET /api/health
import { Hono } from 'hono';
import { getConfig } from '../services/env';
import { isGeminiConfigured } from '../services/gemini';
import { metrics } from '../services/metrics';
import { checkOllamaHealth } from '../services/ollama';
import { isSupabaseConfigured } from '../services/supabaseAdmin';

export const health = new Hono().get('/', async c => {
  const cfg = getConfig();
  const ollama = await checkOllamaHealth(1000);
  const snap = metrics.snapshot();
  return c.json({
    ok: true,
    service: 'vyapaar-mitra-api',
    layers: {
      l1: { ready: true },
      l2: { reachable: ollama.reachable, model: ollama.model },
      l3: { configured: isGeminiConfigured(), modelSet: Boolean(cfg.geminiModel) },
    },
    storage: isSupabaseConfigured() ? 'supabase' : 'mock',
    metrics: {
      totalRequests: snap.totalRequests,
      localHandledPct: snap.localHandledPct,
      l1HandledPct: snap.l1HandledPct,
      headline: snap.headline,
    },
  });
});
