<!-- OWNER: Yash. Master copy of the PRD and SRS. Read-only for everyone else; request changes in requests/<name>.md. -->
# Vyapaar Mitra: PRD, SRS, tech stack and team structure

18 Dec 2026 · Team JustUsLeague, PU Digital Hackathon 2.0

> Read this with docs/team/TEAM_TASKS.md. Edit only the paths you own (section 3.3).

## 1. Tech stack (final)

One TypeScript codebase: a React PWA for the screens, a shared `core` package for the parser and action rules, Supabase for data, and one small server for the cloud AI and WhatsApp work. Versions below are the current npm releases on 18 Dec 2026; pin them in `package.json` so all five laptops build the same thing.

| Layer | Choice | Version | Why |
| --- | --- | --- | --- |
| Language | TypeScript | 5.x from the Vite template (7.1 is out, but stay on what `create-vite` installs) | One language from parser to server; the action schema is shared as types |
| Runtime | Node.js | 22 LTS | Matches Vercel and Supabase Edge tooling |
| App framework | React | 19.3.1 | Everyone knows it; every AI coding tool generates it well |
| Build tool | Vite + @vitejs/plugin-react | 8.4.4 + 6.3.1 | Fast dev server, `npm create vite@latest` |
| PWA | vite-plugin-pwa | 2.0.0 | Manifest, service worker, Add to Home Screen |
| Styling | Tailwind CSS + @tailwindcss/vite | 4.3.5 | Fast mobile UI without writing CSS files |
| Icons | lucide-react | 1.94.0 | Mic, check, undo icons |
| Routing | react-router | 8.5.5 | Home, ledger, party detail, my-khata page |
| Offline queue | Dexie (IndexedDB) | 4.4.7 | Saves entries offline, syncs later (Round 2) |
| Speech to text | Web Speech API, `hi-IN` / `gu-IN` / `en-IN` | Built into Chrome | Free, no key; needs internet in Chrome |
| Fuzzy match | Fuse.js | 7.5.0 | Party and item names with typos and nicknames |
| Schema and validation | Zod | 4.6.7 | One schema for every AI layer’s JSON action; the validator the backend trusts |
| Dates | date-fns | 4.4.0 | “3 din pehle”, daily summary windows |
| Database, auth, storage | Supabase (Postgres + RLS) via @supabase/supabase-js | 2.120.1 (CLI 3.7.0) | Free tier, SQL, row level security per shop, bill photo storage |
| Server for AI and agent | Hono on Vercel Functions (or Supabase Edge Functions) | hono 5.0.3 | Tiny, TypeScript, keeps the Gemini key off the phone |
| Cloud AI (Layer 3) | Gemini Flash via @google/genai | SDK 3.11.1, model Gemini 3.8 Flash (copy the exact id from AI Studio) | Cheap, fast, Hindi and Gujarati; JSON output with a response schema |
| Small model (Layer 2, Round 2+) | Gemma, served later via Ollama or Google AI Studio | Not needed tonight | Fine-tuned on the `corrections` table |
| Messages | WhatsApp click-to-chat `https://wa.me/<phone>?text=` + UPI deep link `upi://pay?pa=&pn=&am=&cu=INR` | No API needed | Customers and suppliers need nothing new |
| QR for UPI | qrcode.react | 4.2.0 | Shows a pay QR on the my-khata page |
| Tests | Vitest | 5.1.2 | Runs the 30-sentence parser test set in under a second |
| Android app (later) | Capacitor core, cli, android | 9.2.0 | Wraps the same PWA as an APK |
| Hosting | Vercel (app + functions) | Free tier | Deploy from GitHub on every push to `main` |
| Code | One GitHub repo, branch per person |  | Merge into `main` at fixed times |

**Repo layout**

One npm-workspaces repo: `packages/core`, `packages/data`, `packages/api-client`, `apps/web`, `apps/api`, `supabase/`, `data/`, `docs/`. The full tree with an owner on every file is in section 3.2.

**Tools acknowledgement (last slide).** React, Vite, TypeScript, Tailwind CSS, vite-plugin-pwa, Supabase, Fuse.js, Zod, Hono, Web Speech API, Google Gemini API, WhatsApp click-to-chat, UPI deep links, Vercel, Capacitor (planned), Gemma (planned). AI coding assistants: list every tool the team actually used.

## 2. Core engine: start now for 7 PM

The core engine is one pure function, `understand(text, shopMemory) → Envelope`, plus the rules that decide whether an action needs “pakka?” before saving. Everything else (screens, Supabase, Gemini) plugs into it. It already works and lives in `packages/core` of the repo skeleton.

**Ownership:** `packages/core/**` belongs to Yash. `schema.ts` and `ports.ts` below are the shared contracts: everyone codes against them and nobody but Yash changes them.

**The contract (agree this first, then nobody changes it without telling the others)**

```ts
type PayMethod = 'upi' | 'cash' | 'card' | 'udhaar';

type Action =
  | { intent: 'sale'; party?: PartyRef; items: LineItem[]; total: number; splits: Split[] }
  | { intent: 'payment_in'; party: PartyRef; amount: number; splits: Split[] }
  | { intent: 'purchase'; party: PartyRef; items: LineItem[]; total: number }
  | { intent: 'payment_out'; party: PartyRef; amount: number; splits: Split[] }
  | { intent: 'price_set'; item: ItemRef; price: number; unit: string }
  | { intent: 'stock_signal'; item: ItemRef }            // "Maggi khatam"
  | { intent: 'order_draft'; party: PartyRef; items: LineItem[] }
  | { intent: 'query_balance'; party: PartyRef }
  | { intent: 'query_summary'; period: 'today' | 'week' }
  | { intent: 'reminder'; party: PartyRef }
  | { intent: 'undo' }
  | { intent: 'chat'; text: string };                    // goes to Layer 3, nothing saved

type Envelope = {
  action: Action;
  confidence: number;          // 0..1, below 0.8 goes to Layer 3
  layer: 'L1' | 'L2' | 'L3';
  needsConfirm: boolean;       // big amount, edit, delete, new party or item
  confirmReason?: 'big_amount' | 'undo' | 'new_party' | 'new_item' | 'split_mismatch';
  raw: string;
};
```

**Order of work, 3:00 to 5:30 PM**

1. **Normaliser** (done in starter): lowercase, Devanagari and Gujarati digits to 0-9, Hindi number words (“pachaas”, “dhai sau”, “dedh”), units to `kg`, `g`, `l`, `pc`, `pkt`.
2. **Intent detection** (done in starter): keyword rules, checked in a fixed order so “Sharma ko 2000 de diye” is `payment_out` and “Ramesh ne 500 diye” is `payment_in`.
3. **Slot extraction** (done in starter): party by Fuse.js over names and aliases; items by Fuse.js over item names and aliases; quantity and unit by regex next to each item; price from the shop’s price list when not spoken.
4. **Payment split** (done in starter): each method keyword with its amount; the one said without an amount takes the remainder (“50 UPI baaki cash” on ₹90 → UPI 50, cash 40).
5. **Confidence and safety** (done in starter): score from intent plus filled slots; `needsConfirm` when the total is over `confirm_limit` (₹5,000), the party or item is new, or splits don’t add up.
6. **Wire it to the screen** (Tirth, in apps/web): mic text → `understand()` → confirmation card → on “haan” or auto-save, the backend writes.
7. **Layer 3 fallback** (Jaivin, in apps/api): when `confidence < 0.8`, POST the text and shop memory to `/api/parse-l3`; Gemini returns the same `Envelope` shape using a Zod-derived JSON schema, and the same validator checks it.
8. **Run the test set** (Yash, with Hardik’s sentences in data/): `npm test` runs `data/test-sentences.json`; report “X of 30 handled locally” every hour.

**Three rules the code enforces, not the AI.** A balance is never stored; it is the sum of udhaar splits minus payments. Undo marks a row `undone` and never deletes. Splits must add up to the total, or the card asks “₹10 baaki udhaar likhu?”.

**Demo sentences the engine must pass by 5:30 PM**

| Say this | Expected card |
| --- | --- |
| Ramesh ko 2 kilo cheeni udhaar | Ramesh: sugar 2 kg ₹90, udhaar ₹90 |
| Ramesh ko 2 kilo cheeni, 50 UPI baaki cash | Ramesh: sugar 2 kg ₹90, UPI ₹50 + cash ₹40 |
| Suresh ne 300 diye, 200 UPI baaki cash | Suresh paid ₹300: UPI ₹200 + cash ₹100 |
| Sharma ko 15000 payment | Pakka? ₹15,000 to Sharma Traders |
| Ramesh ka kitna baaki? | Answer from ledger, nothing saved |
| Cheeni aaj se 46 kilo | Sugar sell price ₹46/kg |
| Maggi khatam | Maggi added to reorder list |
| Ramesh ko reminder bhejo | WhatsApp draft with UPI link |
| Last wala galat tha | Pakka? Undo last entry |
| Diwali pe kya extra rakhu? | Sent to Gemini, advice only |

## 3. Team, repository structure and ownership

Each person owns a fixed set of folders and edits nothing else, so five people can push to one repo without conflicts. Everyone may use any AI tool they like; the rules below apply to all of them. `docs/team/TEAM_TASKS.md` in the repo is the working copy of this section, and `scripts/ownership.json` is the copy the ownership check reads.

**Strict rules (every person, every agent, every session)**

1. Edit only the paths you own (table 3.3). Every other file is read-only: never edit, reformat, rename, move or delete it, even to fix a bug or a type error.
2. Need a change in someone else’s file? Write one line in `requests/<your-name>.md` (file, what, why) and tell the owner. The owner makes it.
3. Only Yash edits the shared contracts `packages/core/src/schema.ts` and `ports.ts`, adds dependencies, or commits `package-lock.json`.
4. No keys or `.env` files in git.
5. Always `git pull origin main` before work, and `npm run check-owners -- <name>` before every push. It fails if you touched a file you don’t own. Mandatory: after every pull, read all of docs/progress/; before every push, update your own docs/progress/\<name>.md.
6. Inside your own paths you have full freedom over design and implementation (Tirth especially, for the app’s look and flow). The product idea is fixed: voice first, confirmation card with Undo, “pakka?” on risky saves, and the AI never writes to the database directly.
7. Delivery path: web app (PWA) first, then an Android APK built with Capacitor from the same `apps/web` code.

**3.1 People and areas**

| Person | Area | Job |
| --- | --- | --- |
| Yash Jadhav | Core engine and repo | Parser and contracts in `packages/core`, root config; pushes the initial structure first; merges pull requests |
| Tirth Bariya | Frontend | `apps/web`: screens, components, mic, PWA, later the Capacitor APK |
| Ananya Yadav | Data | `supabase/` database and `packages/data` data layer |
| Jaivin Vachhani | Backend + AI | `apps/api` server (Gemini and later Gemma AI, advice, WhatsApp/UPI links on the my-khata page, bill photo) and `packages/api-client` |
| Hardik Joshi | Pitch, demo and QA | `data/` test and demo sentences, `docs/pitch/`, phone testing |

Role change, 18 Dec 2026: Hardik and Jaivin swapped roles; all ownership tables in this document reflect it.

**3.2 Full repository structure (owner on every line)**

```text
vyapaar-mitra/
├─ README.md, docs/product/PRD_SRS.md, docs/team/TEAM_TASKS.md, AGENTS.md          YASH
├─ CLAUDE.md, .agent/rules/project.md                      YASH   (tool rule files, all point to AGENTS.md)
├─ package.json, package-lock.json, tsconfig.base.json     YASH   (lockfile: Yash only)
├─ .gitignore, .env.example                                YASH
├─ .github/CODEOWNERS, pull_request_template.md            YASH
├─ scripts/ownership.json, check-owners.mjs                YASH
├─ requests/yash.md | tirth.md | ananya.md | hardik.md | jaivin.md   each person: own file only
│
├─ packages/
│  ├─ core/                    YASH    core engine, no React, no network
│  │  ├─ src/schema.ts                 ★ SHARED CONTRACT: Action, Envelope
│  │  ├─ src/ports.ts                  ★ SHARED CONTRACT: DataPort, AgentPort, LedgerEntry, PartyBalance, DaySummary
│  │  ├─ src/memory.ts                 ShopMemory + demo seed
│  │  ├─ src/normalize.ts              script → Latin, number words, units
│  │  ├─ src/parse.ts                  understand(): Layer 1 parser
│  │  ├─ src/safety.ts                 "pakka?" rules
│  │  ├─ src/messages.ts               card text, UPI and WhatsApp links
│  │  ├─ src/learn.ts                  learnAlias() from corrections
│  │  ├─ src/demo.ts, src/index.ts
│  │  └─ tests/core-sentences.json, parser.test.ts   (also runs data/test-sentences.json)
│  ├─ data/                    ANANYA  implements DataPort
│  │  └─ src/index.ts (getData), mock.ts, supabase.ts, mappers.ts,
│  │     queries/memory.ts, save.ts, balances.ts, ledger.ts, summary.ts
│  └─ api-client/              JAIVIN  implements AgentPort
│     └─ src/index.ts                  createAgent(): parseL3, advice
│
├─ apps/
│  ├─ web/                     TIRTH   React PWA, later Capacitor APK
│  │  ├─ index.html, vite.config.ts, tsconfig.json, public/icons/
│  │  ├─ (capacitor.config.ts, android/)       Round 2
│  │  └─ src/
│  │     ├─ main.tsx, App.tsx (routes only), config.ts (only place that creates data + agent)
│  │     ├─ routes/   Home, Customers, Suppliers, PartyLedger, Today, Settings
│  │     ├─ components/   MicButton, ChatList, ConfirmCard, PakkaDialog, NavBar, PartyRow
│  │     ├─ hooks/    useSpeech, useEngine
│  │     ├─ state/store.ts, i18n/strings.ts, styles/index.css
│  └─ api/                     JAIVIN  Hono server on Vercel
│     └─ src/
│        ├─ app.ts (mounts routes), dev.ts (:8787), vercel.ts
│        ├─ routes/   health.ts       GET  /api/health
│        │            parse-l3.ts     POST /api/parse-l3  {text, memory} → Envelope
│        │            advice.ts       POST /api/advice    {question, summary} → {answer}
│        │            khata.ts        GET  /k/:token      my-khata page
│        │            bill.ts         POST /api/bill      bill photo (Round 2)
│        ├─ services/ gemini.ts, prompts.ts, supabaseAdmin.ts
│        └─ pages/khataPage.ts
│
├─ supabase/                   ANANYA
│  ├─ migrations/001_tables.sql, 002_views.sql, 003_functions.sql, 004_rls.sql
│  └─ seed.sql
├─ data/                       HARDIK  test-sentences.json, demo-sentences.json
└─ docs/
   ├─ README.md, PROGRESS.md (index), product/decisions.md, core/   YASH
   ├─ progress/<name>.md   each person: own file only (done, next, blockers)
   ├─ web/      TIRTH
   ├─ data/     ANANYA
   ├─ api/      JAIVIN
   └─ pitch/    HARDIK  slides, demo-script, qa, shopkeeper-quotes, tools
```

New files and folders are fine inside your own paths. A new top-level folder or package, or any file outside your paths, needs Yash through `requests/<you>.md`. A new document must agree with this PRD and SRS; where it conflicts, this doc wins.

**3.3 May touch / must not touch**

| Person | May edit | Must NOT edit |
| --- | --- | --- |
| Yash Jadhav | `packages/core/**`, root files, `.github/**`, `scripts/**`, `docs/README.md`, `docs/product/**`, `docs/core/**`, `requests/yash.md` | `apps/**`, `packages/data/**`, `packages/api-client/**`, `supabase/**`, `data/**`, other docs folders |
| Tirth Bariya | `apps/web/**`, `docs/web/**`, `requests/tirth.md` | `packages/**`, `apps/api/**`, `supabase/**`, root files. Never import Supabase or call `/api` directly: use `config.ts` |
| Ananya Yadav | `packages/data/**`, `supabase/**`, `docs/data/**`, `requests/ananya.md` | `packages/core/**` (implement `DataPort` exactly), `apps/**`, `packages/api-client/**`, root files. Never edit a migration that already ran; add a new number |
| Jaivin Vachhani | `apps/api/**`, `packages/api-client/**`, `docs/api/**`, `requests/jaivin.md` | `packages/core/**` (return `Envelope` exactly, run `safetyCheck`), `apps/web/**`, `packages/data/**`, `supabase/**`, root files. Never send keys to the browser |
| Hardik Joshi | `data/**`, `docs/pitch/**`, `requests/hardik.md` | All code under `packages/`, `apps/`, `supabase/`, root files |

**3.4 How the pieces connect.** `apps/web` calls `understand()` from core. A `card` or `answer` route goes to `data.*` (Ananya’s package, backed by Supabase). An `l3` route goes to `agent.parseL3()` (Jaivin’s client, which calls `apps/api`, which calls Gemini). `needsConfirm` shows “pakka?” before saving. Until Supabase and the API are ready, the app runs on `mock.ts` and stub routes, so nobody waits for anybody.

**3.5 Git workflow**

1. Yash pushes the initial structure to `main` first and adds the collaborators. Nobody else starts before this.
2. Everyone clones, runs `npm install`, copies `.env.example` to `apps/web/.env.local`, and works on a branch named after themselves.
3. Every session starts with `git pull origin main`.
4. Every 30 to 45 minutes: `npm run check-owners -- <name>`, `npm test`, commit only your paths, `git pull origin main`, push your branch, open a pull request.
5. Yash merges at 3:45, 4:30 and 5:15 PM; everyone pulls `main` after each. Code freeze 5:30 PM.
6. Never force-push, push to `main` directly, or commit `.env` files.

**Shared context across tools.** The rules live in `AGENTS.md`; `CLAUDE.md` and `.agent/rules/project.md` only point to it, so Claude Code, Antigravity, Codex and any other tool read the same rules. Each person keeps `docs/progress/<name>.md` (done, next, blockers, contracts used) and it is mandatory: before every push, their agent updates it and commits it with the work; after every git pull, every agent reads all five progress files before writing code. Everyone gets everyone’s latest progress with a pull. One shared progress file would conflict on every merge, so `docs/PROGRESS.md` is only an index Yash keeps, linking the five files.

**3.6 Yash’s initial prompt (sets up the repo for everyone)**

```text
You are setting up the shared repo for Vyapaar Mitra. Read docs/team/TEAM_TASKS.md, AGENTS.md and docs/product/PRD_SRS.md fully first.
1. Compare the folder tree on disk with docs/team/TEAM_TASKS.md section 2. Create any missing folder or file as a stub whose first line is an OWNER comment naming its owner. Do not invent other folders.
2. Check scripts/ownership.json and .github/CODEOWNERS match section 3 exactly.
3. Confirm docs/product/PRD_SRS.md is at the repo root, and that CLAUDE.md and .agent/rules/project.md point to AGENTS.md.
4. Run npm install, npm test, npm run build, and npm run dev:api then GET /api/health. Fix only files Yash owns; if a teammate's stub fails, report it.
5. Show me git status, then initialise git on main, commit "Initial structure: core engine, contracts, mocks, ownership rules", and stop before pushing so I can add the remote.
```

**3.7 Everyone else’s first prompt**

```text
I am <Tirth Bariya | Ananya Yadav | Hardik Joshi | Jaivin Vachhani>. Read docs/team/TEAM_TASKS.md, AGENTS.md and docs/product/PRD_SRS.md fully before doing anything.
I may edit ONLY the paths listed for me in docs/team/TEAM_TASKS.md section 3. Every other file is read-only: never edit, reformat, move or delete it, even to fix an error. If I need a change outside my paths, write it in requests/<my-name>.md and stop.
Never change packages/core/src/schema.ts or ports.ts, never add dependencies, never touch package-lock.json, never commit keys.
Follow the product idea in docs/team/TEAM_TASKS.md section 0. Inside my paths I have freedom over design and implementation.
My first task: <paste your Round 1 tasks from docs/team/TEAM_TASKS.md section 7>.
Before suggesting a commit, run: npm run check-owners -- <my-name> and npm test.
```

**3.8 Timeline today (IST)**

| Time | Yash | Tirth | Ananya | Jaivin | Hardik |
| --- | --- | --- | --- | --- | --- |
| 3:15 | Push initial structure | Clone, run on mock | Create Supabase project | Get Gemini key | Start sentences |
| 3:15 to 3:45 | Parser fixes | Screens | Migrations, seed | parse-l3 | 30 sentences |
| 3:45 | Merge window |  |  |  |  |
| 3:45 to 4:30 | Team sentences | Ledger, Today, polish | DataPort on Supabase | Advice, my-khata | Slides, quotes |
| 4:30 | Merge window, switch to real data |  |  |  |  |
| 4:30 to 5:15 | Edge cases | Deploy web | Fix data, reset script | Deploy api | Phone testing |
| 5:15 | Last merge window |  |  |  | Backup video |
| 5:30 | Code freeze, rehearse twice |  |  |  |  |

## 4. PRD: product requirements

Vyapaar Mitra is a voice-first AI munim for kirana stores: the owner talks, Mitra records customers, suppliers and payments, chases dues, drafts orders and advises. It targets PS-19, “AI Agent for Small Businesses”.

**Ownership warning.** Each feature below is built only inside its owner’s paths (section 3.3): screens by Tirth in `apps/web`, data by Ananya in `packages/data` and `supabase/`, server and AI calls by Jaivin in `apps/api`, parsing and rules by Yash in `packages/core`, test data and pitch by Hardik in `data/` and `docs/pitch/`. Nobody edits another person’s files to ship a feature; they write a request in `requests/<name>.md`.

**Problem.** About 1.2 to 1.3 crore kiranas run on paper khata (Redseer figure from our proposal; verify before the slide). Owners lose money to forgotten udhaar, late supplier payments and guesswork reordering. Existing apps (Khatabook, OkCredit, Vyapar) need typed forms during rush hour, so entries are skipped.

**Users**

| User | Need | Access |
| --- | --- | --- |
| Shop owner | Record fast, recover udhaar, buy smarter, see totals | Everything |
| Employee or helper | Add entries by voice while the owner is away | Add only; no delete, no totals; big amounts need owner OK |
| Udhaar customer | Know what they owe and pay easily | WhatsApp message + read-only my-khata link, no app |
| Supplier | Clear orders, on-time payment | WhatsApp order message, no app |
| Lender (future) | Proof a shop is creditworthy | Business health score, with the owner’s consent |

**Goals for the hackathon**

1. Round 1 (Fri 7 PM): prove the core loop live. Speak, see the card, ledger updates, reminder with UPI link, “pakka?” on big amounts.
2. Round 2 (Sat 7 PM): a working agent for features 1 to 3, measured accuracy and speed.
3. Finale (Sun 12 PM): features 4 and 5 as believable mocks on seeded data, APK if time allows.

**Features and priority**

| # | Feature | Priority | Round |
| --- | --- | --- | --- |
| 1 | Voice entry with confirmation card and Undo | P0 | R1 |
| 2 | Split payments (UPI + cash + udhaar) with timestamp | P0 | R1 |
| 3 | “Pakka?” on amounts over ₹5,000, undo and new names | P0 | R1 |
| 4 | Balance question (“Ramesh ka kitna baaki?”) | P0 | R1 |
| 5 | Customer ledger screen | P0 | R1 |
| 6 | WhatsApp reminder with UPI link | P0 | R1 |
| 7 | My-khata read-only customer link | P1 | R1 if time, else R2 |
| 8 | Cloud fallback (Gemini) for unclear sentences | P1 | R1 |
| 9 | Price set by voice (“Cheeni aaj se 46 kilo”) | P1 | R2 |
| 10 | Stock in by voice and bill photo, supplier dues | P1 | R2 |
| 11 | “Khatam” and reorder list | P1 | R2 |
| 12 | Supplier order draft on WhatsApp, order vs bill check | P1 | R2 |
| 13 | Daily summary at closing time | P1 | R2 |
| 14 | Business advisor Q&A on the shop’s data | P1 | R2 |
| 15 | Credit limit warnings | P1 | R2 |
| 16 | Employee mode | P2 | R2 |
| 17 | Learning from corrections (aliases) | P2 | R2 |
| 18 | Time-to-reorder nudge from purchase rhythm | P2 | R2 stretch |
| 19 | Supplier price comparison, cost-rise alert | P2 | R2 stretch |
| 20 | Market price reference (govt and mandi data) | P3 | Finale |
| 21 | Monthly analytics | P3 | Finale |
| 22 | Khata to credit score | P3 | Finale mock |
| 23 | Group buying | P3 | Finale vision screen |
| 24 | NFC khata card, offline Indic speech, Gemma Layer 2 | P3 | Roadmap |

**Out of scope for the hackathon.** Stock counting, GST invoicing, payment gateway integration (UPI links only), WhatsApp Business API (click-to-chat only), multi-shop chains.

**Success metrics**

| Metric | Target | How we measure |
| --- | --- | --- |
| Sentences handled by Layer 1 | 24 of 30 or better | `npm test` on the recorded test set |
| Correct action (intent, party, amount) | 90% or better including Layer 3 | Same set through the full pipeline |
| Time from end of speech to card | Under 1.5 s (L1), under 4 s (L3) | Timer in the app, shown in the demo |
| Time per entry vs typing | About 5 s vs 60 s | Stopwatch on 10 entries each, Round 2 |
| Cloud calls per 100 entries | 20 or fewer | `parsed_by` counts in `transactions` |
| Wrong saves | 0 unconfirmed saves over ₹5,000 | Safety rule test |
| Shopkeeper validation | 2 quotes by 6 PM Friday, 1 shop trying it by Saturday | Calls and a visit |

**Business model.** Free core khata for growth, a paid tier for supplier ordering and analytics, and lender partnerships once the khata becomes a credit score.

## 5. SRS: software requirements

The AI decides what a sentence means; code validates and writes. Every layer returns the same `Envelope` (section 2), and only the backend writes to the database.

**Ownership warning.** Every requirement below has one owner (table 5.9). Implement only the requirements you own, only inside your paths. The contracts in `packages/core/src/schema.ts` and `ports.ts` are read-only for everyone except Yash.

**5.1 Functional requirements**

| ID | Requirement | Round |
| --- | --- | --- |
| FR-1 | Capture speech with Web Speech API in hi-IN, gu-IN or en-IN; typed text is accepted the same way | R1 |
| FR-2 | Normalise Devanagari and Gujarati script, number words, units and spelling variants to one Latin form | R1 |
| FR-3 | Classify every message as action, question or chat; chit-chat is never stored | R1 |
| FR-4 | Extract party, items, quantity, unit, price, amount and payment splits | R1 |
| FR-5 | Price items from the shop price list when the price is not spoken | R1 |
| FR-6 | Route: confidence 0.8 or more → card or answer; below → Layer 3; chat → Layer 3, nothing saved | R1 |
| FR-7 | Show a confirmation card for every saved action with time and an Undo button | R1 |
| FR-8 | Ask “pakka?” before saving when a rule in 5.4 fires | R1 |
| FR-9 | Save a transaction and its splits atomically with `raw_text`, `source` and `parsed_by` | R1 |
| FR-10 | Answer balance and today’s summary from the database | R1 |
| FR-11 | Build a WhatsApp reminder link with balance and a UPI link or my-khata link | R1 |
| FR-12 | Serve a read-only my-khata page per customer behind a random token | R1/R2 |
| FR-13 | Record purchases, supplier dues, payments out, price changes, “khatam” and orders | R2 |
| FR-14 | Read a bill photo with Gemini vision into a purchase action | R2 |
| FR-15 | Draft supplier orders and match them to incoming bills | R2 |
| FR-16 | Daily summary at closing time and advisor answers from shop data | R2 |
| FR-17 | Store each correction; add the corrected name as an alias | R2 |
| FR-18 | Learn reorder cycles from purchase and “khatam” events | R2 stretch |

**5.2 Non-functional requirements**

| Area | Requirement |
| --- | --- |
| Speed | Layer 1 under 50 ms per sentence; card on screen under 1.5 s after speech ends |
| Cost | 80% or more of routine entries need no cloud call |
| Devices | Works on a ₹7,000 Android phone in Chrome; installable as a PWA; laptop for the owner dashboard |
| Offline | Entries queue in IndexedDB and sync later (R2); Web Speech needs internet in Chrome |
| Language | Hindi, Gujarati, Hinglish input; Hinglish replies |
| Reliability | No row is ever deleted; undo marks `status = undone` |
| Privacy | RLS per shop; Gemini key only on the server; customer link shows only that customer |
| Usability | One big mic button, no forms needed for any core action, touch targets 48 px or larger |

**5.3 Data model (Supabase Postgres)**

Every table has `id uuid`, `shop_id uuid`, `created_at timestamptz`. Starred tables are needed tonight.

| Table | Columns |
| --- | --- |
| shops \* | name, owner\_phone, upi\_id, language, confirm\_limit (default 5000), employee\_limit (default 1000) |
| shop\_members \* | user\_id, role (owner, employee), display\_name |
| parties \* | type (customer, supplier), name, phone, aliases text\[\], credit\_limit, khata\_token |
| items \* | name, unit, aliases text\[\], sell\_price, buy\_price, pack\_sizes jsonb, active, last\_bought\_at |
| transactions \* | kind (sale, payment\_in, purchase, payment\_out), party\_id, total, status (active, undone), raw\_text, source (voice, text, photo), parsed\_by (L1, L2, L3), created\_by |
| payment\_splits \* | transaction\_id, method (upi, cash, card, udhaar), amount, paid\_at |
| transaction\_items | transaction\_id, item\_id, qty, unit, unit\_price, amount |
| orders, order\_items | supplier\_id, status (draft, sent, received, partial), sent\_at; item\_id, qty, last\_price |
| stock\_events | item\_id, kind (purchase, khatam), qty, at, cycle\_days |
| price\_history | item\_id, side (buy, sell), price, source (owner, bill, govt, mandi), at |
| reminders | party\_id, amount, channel, sent\_at, next\_at, status |
| corrections | raw\_text, wrong\_json, fixed\_json, layer |

The customer balance is a view, never a stored number: udhaar splits on active sales minus active `payment_in` amounts.

**5.4 Confirmation and safety rules (in `safety.ts`)**

| Rule | Fires when | Asks |
| --- | --- | --- |
| big\_amount | Money above `confirm_limit` (₹5,000) | “₹15,000 Sharma Traders ko, pakka?” |
| undo | Any undo, edit or delete | “Last entry hata du, pakka?” |
| new\_party, new\_item | Name not in shop memory | “Naya naam hai. Save karu?” |
| split\_mismatch | Splits do not add to the total | “₹10 baaki udhaar likhu?” |
| over\_credit\_limit | Udhaar would cross the customer’s limit | “Limit cross ho jayegi. Aur dena hai?” |
| employee\_limit | Employee entry above ₹1,000, or any undo by an employee | Owner approval needed |

**5.5 Roles and security**

- Supabase Auth with phone OTP for owners; employees are invited by the owner and get role `employee`.
- RLS: every policy checks `shop_id in (select shop_id from shop_members where user_id = auth.uid())`; employees cannot update or select totals views.
- The my-khata page uses a random 16-byte `khata_token`; it reads through a server route, not the anon key.
- The Gemini key lives in server environment variables only.

**5.6 Server API**

| Route | Input | Output |
| --- | --- | --- |
| POST /api/parse-l3 | text, memory summary | Envelope (layer L3), validated by zod, then safetyCheck |
| POST /api/advice | question, shop stats | Short Hinglish answer |
| POST /api/bill | photo | purchase Envelope (R2) |
| GET /k/:token | none | my-khata HTML page with UPI button |

Saves go through the Postgres function `save_action(jsonb)` so a transaction and its splits commit together.

**5.7 Parser spec (Layer 1)**

Pipeline: normalise → undo check → party (name before ko, ne, se, ka) → items (Fuse.js over names and aliases) → quantities next to each item → prices from list → payment splits (method with nearest number, remainder to the method said without a number) → intent rules in fixed order (balance question, summary, reminder, khatam, price, order, purchase, payment, sale) → confidence → safety. The intent table and trigger words from the build plan apply; the code in `parse.ts` is the source of truth.

**5.8 Layer 3 prompt rules.** Return JSON only, matching the Envelope schema; never invent a party or item not in the list without `isNew: true`; amounts in rupees as numbers; chat and advice return intent `chat` with an answer; the same `safetyCheck` runs on its output.

**5.9 Requirement owners**

| Requirements | Owner | Where |
| --- | --- | --- |
| FR-1 speech capture, FR-7 card and Undo, FR-8 pakka dialog, screens, PWA, APK | Tirth Bariya | `apps/web/**` |
| FR-2 normalise, FR-3 classify, FR-4 extract, FR-5 price, FR-6 route, 5.4 safety rules, FR-17 aliases, FR-18 reorder cycles | Yash Jadhav | `packages/core/**` |
| FR-9 atomic save, FR-10 balance and summary queries, 5.3 data model, 5.5 RLS, offline queue storage | Ananya Yadav | `packages/data/**`, `supabase/**` |
| FR-6 Layer 3 call, FR-11 reminder message, FR-12 my-khata page, FR-14 bill photo, FR-16 advice, 5.6 server API, 5.8 prompt | Jaivin Vachhani | `apps/api/**`, `packages/api-client/**` |
| Test set for the metrics, demo script, phone QA | Hardik Joshi | `data/**`, `docs/pitch/**` |
| FR-13 and FR-15 span core (parsing), data (tables) and web (screens) | Each owner builds their part | Agreed through `requests/` |
