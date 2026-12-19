// OWNER: Jaivin (apps/api). Where khata links should point.
// PUBLIC_BASE_URL wins. Otherwise use the browser's Origin header (the address the shopkeeper opened
// the app on, e.g. http://192.168.1.5:5173 on a phone), because the Vite proxy rewrites the Host to
// localhost:8787. Fall back to the request URL. Only plain http(s) origins are accepted.
import type { Context } from 'hono';
import { getConfig } from '../services/env';

export function linkBase(c: Context): string {
  const configured = getConfig().publicBaseUrl;
  if (configured) return configured;
  const origin = c.req.header('origin');
  if (origin) {
    try {
      const u = new URL(origin);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.origin;
    } catch {
      /* ignore a malformed Origin header */
    }
  }
  return new URL(c.req.url).origin;
}
