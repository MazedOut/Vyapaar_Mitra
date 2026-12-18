// OWNER: Jaivin (apps/api). Local dev server on :8787 (Vite proxies /api and /k here).
import { serve } from '@hono/node-server';
import { app } from './app';
serve({ fetch: app.fetch, port: 8787 }, i => console.log(`api on http://localhost:${i.port}`));
