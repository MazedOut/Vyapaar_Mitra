// OWNER: Jaivin (apps/api). POST /api/parse-l3 {text, memory} -> Envelope.
// Backward-compatible contract for @vyapaar/api-client AgentPort.
// Routes through L2 (Ollama Gemma) first, then L3 (Gemini Flash), always validated + safetyCheck()'d.
import { Hono } from 'hono';
import { z } from 'zod';
import { safetyCheck, type ShopMemory } from '@vyapaar/core';
import { metrics } from '../services/metrics';
import { parseWithLayers } from '../services/pipeline';
import { fallbackChatEnvelope } from '../services/validation';

const BodySchema = z.object({
  text: z.string().min(1).max(2000),
  memory: z.object({
    shopName: z.string().min(1),
    upiId: z.string().optional(),
    confirmLimit: z.number().nonnegative(),
    parties: z.array(z.any()),
    items: z.array(z.any()),
  }),
  role: z.enum(['owner', 'employee']).optional(),
  employeeLimit: z.number().positive().optional(),
  currentBalance: z.number().optional(),
});

export const parseL3 = new Hono().post('/', async c => {
  const rawBody = await c.req.json().catch(() => null);
  const parsed = BodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid parse-l3 payload', details: parsed.error.flatten() } },
      422,
    );
  }
  const { text, memory, role, employeeLimit, currentBalance } = parsed.data;
  const shopMemory = memory as ShopMemory;
  try {
    const result = await parseWithLayers(text, shopMemory, { role, employeeLimit, currentBalance });
    metrics.record({
      endpoint: '/api/parse-l3',
      layerUsed: result.layerUsed,
      latencyMs: result.latencyMs,
      intent: result.envelope.action.intent,
      route: result.envelope.route,
      fallbackReason: result.fallbackReason,
    });
    return c.json(safetyCheck(result.envelope, shopMemory, { role, employeeLimit, currentBalance }));
  } catch {
    const fallback = fallbackChatEnvelope(text, 'L3');
    return c.json(safetyCheck(fallback, shopMemory, { role, employeeLimit, currentBalance }));
  }
});
