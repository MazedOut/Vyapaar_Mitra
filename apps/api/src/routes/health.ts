// OWNER: Jaivin (apps/api). GET /api/health
import { Hono } from 'hono';
export const health = new Hono().get('/', c => c.json({ ok: true }));
