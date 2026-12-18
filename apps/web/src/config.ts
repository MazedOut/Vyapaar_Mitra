// OWNER: Tirth (apps/web). The ONLY place the app creates data and agent clients.
import { getData } from '@vyapaar/data';
import { createAgent } from '@vyapaar/api-client';

export const data = getData({
  useMock: import.meta.env.VITE_USE_MOCK !== '0',
  url: import.meta.env.VITE_SUPABASE_URL,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  shopId: import.meta.env.VITE_SHOP_ID,
});
export const agent = createAgent(import.meta.env.VITE_API_BASE ?? '');
