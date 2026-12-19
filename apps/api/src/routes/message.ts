// OWNER: Jaivin (apps/api). POST /message {shopId, userId, text, role?, language?}
import { Hono } from 'hono';
import { z } from 'zod';
import { linkBase } from './link-base';
import { handleMessage } from '../services/pipeline';

const MessageBodySchema = z.object({
  shopId: z.string().min(1).max(100),
  userId: z.string().min(1).max(100),
  text: z.string().trim().min(1).max(2000),
  role: z.enum(['owner', 'employee']).optional(),
  language: z.enum(['hinglish', 'hi', 'gu', 'en']).optional(),
  source: z.enum(['voice', 'text', 'photo']).optional(),
});

export const message = new Hono().post('/', async c => {
  const rawBody = await c.req.json().catch(() => null);
  const parsed = MessageBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'shopId, userId, and non-empty text are required', details: parsed.error.flatten() } },
      422,
    );
  }
  // Khata links point at PUBLIC_BASE_URL, else at the address the app was opened on (Vite proxies /k).
  const publicBaseUrl = linkBase(c);
  const result = await handleMessage({ ...parsed.data, publicBaseUrl });
  return c.json(result);
});
