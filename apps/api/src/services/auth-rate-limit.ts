import { createHash } from 'node:crypto';
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const attempts = new Map<string, { count: number; until: number }>();
function address(c: Context) {
  if (process.env.VERCEL) return c.req.header('x-vercel-forwarded-for')?.split(',')[0] ?? 'unknown';
  try { return getConnInfo(c).remote.address ?? 'unknown'; } catch { return 'local'; }
}
// Reserve attempts before lookup so concurrent requests share the same budget.
export function reserve(c: Context, invite: string, now = Date.now()) {
  const keys = ['ip:' + address(c), 'invite:' + digest(invite.toUpperCase())];
  if (attempts.size > 1000) {
    for (const [key, v] of attempts) if (v.until <= now) attempts.delete(key);
  }
  const buckets = keys.map(key => {
    const existing = attempts.get(key);
    return existing && existing.until > now ? existing : { count: 0, until: now + 600000 };
  });
  const retryAfter = Math.ceil(Math.max(0, ...buckets.map(v => v.count >= 5 ? v.until - now : 0)) / 1000);
  if (!retryAfter) buckets.forEach((v, i) => { v.count++; attempts.set(keys[i], v); });
  return { retryAfter, success: () => buckets.forEach(v => { v.count--; }) };
}
