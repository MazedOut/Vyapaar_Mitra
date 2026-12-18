// OWNER: Hardik (apps/api). POST /api/bill (photo) -> purchase Envelope. Round 2.
import { Hono } from 'hono';
export const bill = new Hono().post('/', c => c.json({ error: 'Round 2' }, 501));
