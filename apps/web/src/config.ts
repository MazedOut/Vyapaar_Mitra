// OWNER: Tirth (apps/web). The ONLY place the app creates data and agent clients.
// Every message goes app -> apps/api (L1 core -> L2 Gemma -> L3 Gemini -> validation -> Supabase/demo data).
// The app reads all shop data through the same server, so every screen shows what the server saved.
import { createAgent, createApiClient, createRemoteData } from '@vyapaar/api-client';

const base = import.meta.env.VITE_API_BASE ?? '';
export const SHOP_ID = 'demo-shop'; // the server maps this to SHOP_ID (Supabase seed shop) or the seeded demo shop
export const USER_ID = 'owner';

export const api = createApiClient(base);
export const data = createRemoteData(base, SHOP_ID, USER_ID);
export const agent = createAgent(base);
