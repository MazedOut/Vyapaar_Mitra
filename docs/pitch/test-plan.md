<!-- OWNER: Hardik -->
# Vyapaar Mitra — Master QA Test Plan (52 Full-Stack Cases + 102 Parser Cases)

**Date**: 19 Dec 2026  
**Sources of Truth**:
- Parser dataset: `data/test-sentences.json` (**102 sentences** — 46 Hinglish, 25 Hindi Devanagari, 31 Gujarati) + report `data/test-results.md`
- Structured E2E cases: `data/e2e-test-cases.json` (**52 cases**, `TC-01`–`TC-52`)
- Live audit backlog: `BUGS.md` (Yash, 19 Dec)

---

## 1. Historical Summary Status Across Integrated Stack (`08932c5`)

| Area | Total E2E Cases | Pass | Fail (Known) | Pending Live / Device | Owner |
| --- | ---: | ---: | ---: | ---: | --- |
| Core Parser & Safety (`TC-01`–`TC-13`) | 13 | 9 | 4 (`VM-28`, `VM-40`, `VM-66`, `VM-70`) | 0 | Yash |
| Integrated API (`TC-14`–`TC-22`) | 9 | 9 | 0 | 0 | Jaivin |
| 3-Layer AI Routing (`TC-23`–`TC-26`) | 4 | 4 | 0 | 0 | Jaivin |
| Supabase DB & Data Mode (`TC-27`–`TC-30`) | 4 | 2 | 1 (`service_role` GRANTs) | 1 (`auto` fallback) | Ananya |
| WhatsApp, UPI & Khata Links (`TC-31`–`TC-33`) | 3 | 3 | 0 | 0 | Jaivin |
| Web UI, PWA & Android Chrome (`TC-34`–`TC-40`) | 7 | 3 | 0 | 4 (HTTPS/phone/throttle) | Tirth / Hardik |
| **Total** | **40** | **30** | **5** | **5** | **Team** |

---

## 2. How to Execute Each Layer

1. **Automated Core + API (`npm test`)**: Runs `packages/core` Vitest (**135+ parser + 25 engine**) and `apps/api/tests/api.test.ts` (**16 tests**).
2. **Expanded 72-Sentence Parser Eval**: Covers `b89274f` verb-vs-item guard (`de gaye`), 3-way splits, Hindi fractional qty (`aadha`/`dedh`/`dhai`), pack sizes (`bori`/`peti`), `new_party`, `split_mismatch`, `₹15k`/`7.5k`/Gujarati `પચ્ચીસ હજાર`, weekly/monthly summaries, and noisy chit-chat.
3. **Web UI / Accessibility Audit**: `node apps/web/audit.mjs` (360 / 768 / 1440 px, Paper / Onyx / Lite contrast, `HoldSeal`, `UndoRing`).
4. **Live Integrated Demo Smoke (`npm run demo`)**: Verify `GET http://localhost:8787/api/health`, run lines `a–f` from `docs/DEMO.md`, test `HoldSeal` 700 ms hold, test `Undo` + `WhatsApp` + `UPI QR`.
5. **Physical 2-Phone Android Chrome QA**: Follow `TC-39`–`TC-40` and `docs/pitch/phone-qa.md` over **Vercel HTTPS** or **`npx localtunnel --port 5173`** (Chrome blocks mic over plain `http://192.168.x.x`).

---

## 3. Historical Open Defects (5 from prior run)

| Defect | Case | Severity | Owner | Summary |
| --- | --- | --- | --- | --- |
| `VM-40` | `TC-09` | **High (wrong qty)** | Yash | `"पटेल भाई से 50 किलो गेहूं का आटा मंगवाना है"` returns `qty: 1` instead of `50` across `"gehun ka ata"`. |
| `VM-70` | `TC-12` | **Medium (false summary)** | Yash | `"Aaj barish hogi kya?"` triggers `query_summary` (`answer`, conf `0.9`) instead of `chat` (`l3`). |
| `VM-66` | `TC-11` | **Medium (missed intent)** | Yash | `"Is mahine ki summary batao"` routes to `chat` (`l3`) instead of `query_summary` (`period: 'month'`). |
| `VM-28` | `TC-10` | **Low (Round 2 polish)** | Yash | `"Colgate toothpaste khatam"` displays folded `Colgate Tuthpaste`. |
| `DB-01` | `TC-29` | **Medium (grant fix)** | Ananya | `004_rls.sql` grants only to `anon`/`authenticated`; `service_role` needs GRANTs (API falls back to `anon` safely today). |

## 4. New run on latest main (49b4e39) and Hardik QA data (19 Dec 2026)

- Automated `npm test` on `49b4e39`: **208/208 core + 26/26 API = 234/234 passing** (parser median **0.18 ms**).
- 30 new synthetic parser cases (`VM-73`–`VM-102`): **23/30 (76.7%)** strict; all 102: **91/102 (89.2%)**.
- New isolated API probes (`TC-41`–`TC-48`): **5 pass, 3 fail** (`TC-46`–`TC-48` reproduce invalid writes in demo mode only; do not touch live shop).
- New `BUGS.md` audit regression cases (`TC-49`–`TC-52`): **3/3 P0 pass** (`price_set`/khatam/order/reminder persistence, `/k/:token` hiding undone entries & origin-aware URL, `/api/health` missing-key warning & `.env` comment parsing); `TC-52` tracks open P1 gaps (`kal`, `source`, `stock_events` undo).
- Live Supabase & physical-device HTTPS mic scenarios were not rerun in this session.
- See `data/test-results.md`, `data/e2e-test-cases.json`, and `qa-regression-runbook.md`.
