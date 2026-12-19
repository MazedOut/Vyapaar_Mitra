import type { MiddlewareHandler } from 'hono';
import { authMode } from '../services/auth-config';
import { bindOwner, identity } from '../services/auth-identity';
import { describe } from '../services/auth-store';

export const authMiddleware: MiddlewareHandler = async (c, next) => {
  const path = c.req.path;
  if (authMode() === 'off' || path === '/api/health' || /^\/k\/[^/]+$/.test(path) || path.startsWith('/api/auth/')) return next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Authorization', { append: true });
  const session = identity(c);
  if (!session) return c.json({ error: { code: 'LOGIN_REQUIRED' } }, 401);
  if (session.role === 'customer') {
    if (!path.startsWith('/api/me/')) return c.json({ error: { code: 'FORBIDDEN' } }, 403);
    if (!await describe(session)) return c.json({ error: { code: 'LOGIN_REQUIRED' } }, 401);
  } else {
    await bindOwner(c, session);
  }
  return next();
};
