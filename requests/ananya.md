# Change requests from ananya
One line each: file or package, what you need, why. The owner ticks it when done.

- [x] **Yash** `.env.example` | Add `SUPABASE_URL=` (server) and `SUPABASE_ANON_KEY=` (app/server alias) alongside `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` | Needed by server-side scripts and `apps/api/src/services/supabaseAdmin.ts` while keeping `.env.example` read-only for Ananya. *(Done 18 Dec 18:10 by Yash: `.env.example` now lists every server and app variable; the server reads `SUPABASE_ANON_KEY` when there is no service key.)*
