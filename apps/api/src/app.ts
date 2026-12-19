// OWNER: Jaivin (apps/api). Mounts middleware and routes only. Logic lives in routes/ and services/.
import { Hono } from 'hono';
import { authMiddleware } from './middleware/auth';
import { authRoutes } from './routes/auth';
import { customers } from './routes/customers';
import { me } from './routes/me';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { getConfig } from './services/env';
import { confirm, correction, undo } from './routes/actions';
import { dataRoutes } from './routes/data';
import { fix } from './routes/fix';
import { advice } from './routes/advice';
import { analyticsRoute } from './routes/analytics';
import { bill } from './routes/bill';
import { health } from './routes/health';
import { khata } from './routes/khata';
import { links } from './routes/links';
import { message } from './routes/message';
import { parseL3 } from './routes/parse-l3';
import { reorderRoute } from './routes/reorder';
import { scanBill } from './routes/scan-bill';
import { settingsRoute } from './routes/settings';
import { metricsRoute, summary } from './routes/summary';
import { transcribeRoute } from './routes/transcribe';

export const app = new Hono();

app.use('*', secureHeaders());
app.use(
  '*',
  cors({
    origin: origin => {
      if (!origin) return origin;
      const allowed = getConfig().allowedOrigins;
      return allowed.includes(origin) ? origin : undefined;
    },
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use('/api/scan-bill', bodyLimit({
  maxSize: 6 * 1024 * 1024, // 6 MB cap for compressed bill images
  onError: c => c.json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Bill photo bahut badi hai (max 6 MB).' } }, 413),
}));
app.use('/api/transcribe', bodyLimit({
  maxSize: 6 * 1024 * 1024, // 6 MB cap for short voice recordings
  onError: c => c.json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Voice recording bahut badi hai (max 6 MB).' } }, 413),
}));
app.use('*', async (c, next) => {
  if (c.req.path === '/api/scan-bill' || c.req.path === '/api/transcribe') return next();
  return bodyLimit({
    maxSize: 1024 * 1024, // 1 MB cap for text/JSON requests
    onError: ctx => ctx.json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds 1 MB limit.' } }, 413),
  })(c, next);
});

// Existing /api/* endpoints (used by @vyapaar/api-client and Vite proxy)
app.use('*', authMiddleware);
app.route('/api/auth', authRoutes);
app.route('/api/customers', customers);
app.route('/api/me', me);
app.route('/api/health', health);
app.route('/api/parse-l3', parseL3);
app.route('/api/advice', advice);
app.route('/api/analytics', analyticsRoute);
app.route('/api/bill', bill);
app.route('/api/scan-bill', scanBill);
app.route('/api/transcribe', transcribeRoute);
app.route('/api/reorder', reorderRoute);
app.route('/api/settings', settingsRoute);
app.route('/k', khata);
app.route('/api/data', dataRoutes);

// Core backend endpoints (mounted both at root and under /api for Vite proxy compatibility)
app.route('/message', message);
app.route('/api/message', message);
app.route('/confirm', confirm);
app.route('/api/confirm', confirm);
app.route('/undo', undo);
app.route('/api/undo', undo);
app.route('/correction', correction);
app.route('/api/correction', correction);
app.route('/fix', fix);
app.route('/api/fix', fix);
app.route('/summary', summary);
app.route('/api/summary', summary);
app.route('/metrics', metricsRoute);
app.route('/api/metrics', metricsRoute);
app.route('/links', links);
app.route('/api/links', links);

app.notFound(c => c.json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }, 404));

app.onError((err, c) => {
  console.error('[api] unhandled error:', err.message);
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Kuch gadbad ho gayi. Thodi der me try karo.' } }, 500);
});
