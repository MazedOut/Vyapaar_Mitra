import { randomBytes } from 'node:crypto';
import type { AuthMode } from '@vyapaar/core';
import { loadEnv } from './env';

loadEnv();
const production = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
export function authMode(): AuthMode {
  return process.env.AUTH_MODE === 'enforce' ? 'enforce' : 'off';
}
const secret = process.env.AUTH_SECRET?.trim();
if (production && authMode() === 'enforce' && !secret) {
  throw new Error('AUTH_SECRET is required in production with AUTH_MODE=enforce.');
}
if (!secret && !production) console.warn('[auth] Temporary session secret. Sessions reset on restart.');
export const signingKey = secret ? Buffer.from(secret) : randomBytes(32);
