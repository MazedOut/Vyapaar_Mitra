# Change requests from ananya
One line each: file or package, what you need, why. The owner ticks it when done.

- [ ] **Yash** `.env.example` | Add `SUPABASE_URL=` (server) and `SUPABASE_ANON_KEY=` (app/server alias) alongside `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` | Needed by server-side scripts and `apps/api/src/services/supabaseAdmin.ts` while keeping `.env.example` read-only for Ananya.
