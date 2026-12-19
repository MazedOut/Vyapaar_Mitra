// OWNER: Tirth (apps/web). The ONLY place the app creates data and agent clients.
// Every message goes app -> apps/api (L1 core -> L2 Gemma -> L3 Gemini -> validation -> Supabase/demo data).
// The app reads all shop data through the same server, so every screen shows what the server saved.
import { createAgent, createApiClient, createRemoteData } from '@vyapaar/api-client';
import { accessOptions, shopOptions } from './features/auth/session';

const rawApiBase = (import.meta.env.VITE_API_BASE ?? '').trim();

export const apiBaseMissing = import.meta.env.PROD && rawApiBase.length === 0;

if (apiBaseMissing) {
  console.error('VITE_API_BASE is not configured for production build.');
}

export const SHOP_ID = 'demo-shop'; // the server maps this to SHOP_ID (Supabase seed shop) or the seeded demo shop
export const USER_ID = 'owner';

export const access = createApiClient(rawApiBase, accessOptions);
export const api = createApiClient(rawApiBase, shopOptions);
export const data = createRemoteData(rawApiBase, SHOP_ID, USER_ID, shopOptions);
export const agent = createAgent(rawApiBase, shopOptions);
