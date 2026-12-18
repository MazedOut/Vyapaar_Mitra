// OWNER: Hardik (apps/api). POST /api/advice {question, summary} -> {answer}
import { Hono } from 'hono';
import type { DaySummary } from '@vyapaar/core';
import { geminiAdvice } from '../services/gemini';

export const advice = new Hono().post('/', async c => {
  const { question, summary } = await c.req.json<{ question: string; summary?: DaySummary }>();
  try { return c.json({ answer: await geminiAdvice(question, summary) }); }
  catch { return c.json({ answer: 'Abhi jawab nahi de pa raha hu, thodi der me try karo.' }); }
});
