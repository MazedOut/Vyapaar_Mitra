// OWNER: Jaivin (apps/api). POST /api/parse-l3 {text, memory} -> Envelope (layer L3). Contract: packages/core/src/schema.ts (read-only).
import { Hono } from 'hono';
import { safetyCheck, type Envelope, type ShopMemory } from '@vyapaar/core';
import { geminiParse } from '../services/gemini';

export const parseL3 = new Hono().post('/', async c => {
  const { text, memory } = await c.req.json<{ text: string; memory: ShopMemory }>();
  try {
    const env = await geminiParse(text, memory);
    return c.json(safetyCheck({ ...env, layer: 'L3' }, memory));
  } catch {
    const fallback: Envelope = { action: { intent: 'chat', text }, confidence: 0, layer: 'L3', route: 'l3', needsConfirm: false, confirmReasons: [], raw: text };
    return c.json(fallback);
  }
});
