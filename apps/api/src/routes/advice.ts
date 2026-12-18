// OWNER: Jaivin (apps/api). POST /api/advice {question, summary?, shopId?} -> {answer, layerUsed, latencyMs}
import { Hono } from 'hono';
import { z } from 'zod';
import type { DaySummary } from '@vyapaar/core';
import { FRIENDLY_ADVICE_FALLBACK, geminiAdviceDetailed } from '../services/gemini';
import { metrics } from '../services/metrics';
import { getActiveReorderList, getBalances, getTodaySummary, loadShopMemory } from '../services/store';

const BodySchema = z.object({
  question: z.string().min(1).max(2000),
  summary: z.record(z.string(), z.unknown()).optional(),
  shopId: z.string().min(1).optional(),
});

export const advice = new Hono().post('/', async c => {
  const rawBody = await c.req.json().catch(() => null);
  const parsed = BodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid advice payload', details: parsed.error.flatten() } },
      422,
    );
  }
  const { question, summary, shopId } = parsed.data;
  try {
    let context: Record<string, unknown> | DaySummary | undefined = summary as DaySummary | undefined;
    if (shopId) {
      const [memory, liveSummary, balances] = await Promise.all([
        loadShopMemory(shopId).catch(() => undefined),
        getTodaySummary(shopId).catch(() => undefined),
        getBalances(shopId).catch(() => []),
      ]);
      context = {
        shopName: memory?.shopName,
        summary: summary ?? liveSummary,
        topDues: balances
          .filter(b => b.balance > 0)
          .sort((a, b) => b.balance - a.balance)
          .slice(0, 5)
          .map(({ name, type, balance }) => ({ name, type, balance })),
        reorderList: getActiveReorderList(shopId).map(r => r.name),
      };
    }

    const result = await geminiAdviceDetailed(question, context);
    metrics.record({
      endpoint: '/api/advice',
      layerUsed: 'L3',
      latencyMs: result.latencyMs,
      intent: 'chat',
      route: 'l3',
      fallbackReason: result.fallbackReason,
    });
    return c.json({ answer: result.answer, layerUsed: 'L3', latencyMs: result.latencyMs });
  } catch {
    return c.json({ answer: FRIENDLY_ADVICE_FALLBACK, layerUsed: 'L3', latencyMs: 0 });
  }
});
