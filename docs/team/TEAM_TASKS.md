# Vyapaar Mitra: team tasks, repository structure and ownership

> **Give this file and docs/product/PRD_SRS.md to your AI agent before it writes any code.** Start every session with:
> **"I am <name>. Follow docs/team/TEAM_TASKS.md and docs/product/PRD_SRS.md. Edit only the paths I own."**
> Use any AI tool you like. The rules below apply whichever tool you use.

---

## ⚠ STRICT RULES (read first, every time)

1. **You edit only the paths you own (section 3).** Every other file is **read-only** for you and your agent: do not edit, reformat, rename, move, delete or "quickly fix" it, even if it has a bug or a type error.
2. **Need a change in someone else's file?** Write one line in `requests/<your-name>.md` (file, what, why) and tell the owner in the team chat. The owner makes the change.
3. **Shared contracts are Yash's only:** `packages/core/src/schema.ts` and `packages/core/src/ports.ts`. Everyone codes against them; nobody else changes them.
4. **Dependencies and `package-lock.json` are Yash's only.** Everything needed for Round 1 is already installed. Ask for new packages in your requests file.
5. **No secrets in git.** Keys go only in `.env.local` / `.env` (ignored) and in Vercel or Supabase settings.
6. **Progress files are mandatory:** after every `git pull`, read all of `docs/progress/*.md`; before every push, update your own `docs/progress/<your-name>.md`.
7. **Always start from the latest `main`** (`git pull origin main`) and **always run `npm run check-owners -- <name>` before you push.** It fails if you touched a file you don't own.
8. **Follow the product idea (section 0).** Inside your own folder you are free to design and build as you like; you are not free to change what the product is.

---

## 0. What we are building and how it ships

**Product idea (fixed for everyone).** Vyapaar Mitra is a voice-first AI munim for kirana shops. The owner speaks freely in Hindi, Gujarati or Hinglish. Mitra treats each message as an **action**, a **question** or **chat**. Every saved action shows a **confirmation card with Undo**; big amounts, undo and new names ask **"pakka?"**. **The AI never writes to the database directly:** every AI layer returns an `Envelope`, code validates it, then the data layer saves it. Our own parser handles most sentences; the cloud model (Gemini) handles only hard sentences and advice. Full details: docs/product/PRD_SRS.md.

**Delivery path.**
1. **Web app first** (Round 1 and Round 2): a React PWA that runs in Chrome on laptops and Android phones and installs to the home screen from a link.
2. **Android app next** (Round 2 or finale): the same `apps/web` code wrapped with Capacitor into an APK. No separate mobile codebase.

**Creative freedom.** Inside your own paths you choose the design, layout, component structure, file names, styles, SQL style and prompts. Tirth has full freedom over how the app looks and flows. Fixed for all: the product idea, the contracts, and these rules.

---

## 1. People and areas

| Person | Area | One-line job |
| --- | --- | --- |
| **Yash Jadhav** | Core engine + repo | Parser and contracts in `packages/core`; repo setup, root config; pushes first; merges pull requests |
| **Tirth Bariya** | Frontend | The app in `apps/web`: screens, components, mic, PWA, later the Capacitor APK |
| **Ananya Yadav** | Data | Supabase database in `supabase/` and the data layer in `packages/data` |
| **Jaivin Vachhani** | Backend + AI | Server in `apps/api` (Gemini and later Gemma AI, advice, WhatsApp/UPI links on the my-khata page, bill photo) and `packages/api-client` |
| **Hardik Joshi** | Pitch, demo and QA | Test and demo sentences in `data/`, pitch material and demo in `docs/pitch/`, phone testing |

> **Role change, 18 Dec 2026:** Hardik and Jaivin swapped roles. Jaivin owns the backend and AI; Hardik owns pitch, demo and test data. Every ownership list below, `scripts/ownership.json` and `.github/CODEOWNERS` reflect this.

---

## 2. Full repository structure (owner on every line)

```
vyapaar-mitra/
│
├─ README.md                       YASH    how to run
├─ docs/team/TEAM_TASKS.md                   YASH    this file
├─ docs/product/PRD_SRS.md                      YASH    product + software requirements (master copy)
├─ AGENTS.md                       YASH    rules every AI agent must follow (any tool)
├─ CLAUDE.md                       YASH    Claude Code rules file → points to AGENTS.md
├─ .agent/rules/project.md         YASH    Antigravity rules file → points to AGENTS.md
├─ package.json                    YASH    npm workspaces, root scripts
├─ package-lock.json               YASH    only Yash commits it
├─ tsconfig.base.json              YASH
├─ .gitignore                      YASH
├─ .env.example                    YASH    names of all env vars, no values
├─ .github/
│  ├─ CODEOWNERS                   YASH
│  └─ pull_request_template.md     YASH
├─ scripts/
│  ├─ ownership.json               YASH    machine-readable copy of this ownership map
│  └─ check-owners.mjs             YASH    npm run check-owners -- <name>
├─ requests/
│  ├─ yash.md                      YASH    each person writes ONLY in their own file
│  ├─ tirth.md                     TIRTH
│  ├─ ananya.md                    ANANYA
│  ├─ jaivin.md                    JAIVIN
│  └─ hardik.md                    HARDIK
│
├─ packages/
│  ├─ core/                        YASH    ── CORE ENGINE (no React, no network) ──
│  │  ├─ package.json
│  │  ├─ README.md
│  │  ├─ src/
│  │  │  ├─ schema.ts              YASH    ★ SHARED CONTRACT: Action, Envelope (zod)
│  │  │  ├─ ports.ts               YASH    ★ SHARED CONTRACT: DataPort, AgentPort, LedgerEntry, PartyBalance, DaySummary
│  │  │  ├─ memory.ts              YASH    ShopMemory type + demo seed
│  │  │  ├─ normalize.ts           YASH    script → Latin, number words, units
│  │  │  ├─ parse.ts               YASH    understand(): Layer 1 parser
│  │  │  ├─ safety.ts              YASH    "pakka?" rules
│  │  │  ├─ messages.ts            YASH    card text, UPI link, WhatsApp links
│  │  │  ├─ learn.ts               YASH    learnAlias() from corrections
│  │  │  ├─ demo.ts                YASH    CLI demo
│  │  │  └─ index.ts               YASH    public exports
│  │  └─ tests/
│  │     ├─ core-sentences.json    YASH
│  │     └─ parser.test.ts         YASH    also runs data/test-sentences.json
│  │
│  ├─ data/                        ANANYA  ── DATA LAYER (implements DataPort) ──
│  │  ├─ package.json
│  │  └─ src/
│  │     ├─ index.ts               ANANYA  getData(): picks mock or Supabase
│  │     ├─ mock.ts                ANANYA  in-memory DataPort (works now, keep working)
│  │     ├─ supabase.ts            ANANYA  real DataPort
│  │     ├─ mappers.ts             ANANYA  DB rows ↔ core types
│  │     └─ queries/
│  │        ├─ memory.ts           ANANYA  loadMemory
│  │        ├─ save.ts             ANANYA  saveAction, undoLast
│  │        ├─ balances.ts         ANANYA  balances, balanceOf
│  │        ├─ ledger.ts           ANANYA  ledger
│  │        └─ summary.ts          ANANYA  todaySummary
│  │
│  └─ api-client/                  JAIVIN  ── BROWSER CLIENT FOR apps/api (implements AgentPort) ──
│     ├─ package.json
│     └─ src/index.ts              JAIVIN  createAgent(): parseL3, advice
│
├─ apps/
│  ├─ web/                         TIRTH   ── FRONTEND (React PWA, later Capacitor APK) ──
│  │  ├─ package.json
│  │  ├─ index.html
│  │  ├─ vite.config.ts                    PWA manifest, dev proxy to :8787
│  │  ├─ tsconfig.json
│  │  ├─ public/icons/                     PWA icons
│  │  ├─ (capacitor.config.ts, android/)   Round 2: APK lives here
│  │  └─ src/
│  │     ├─ main.tsx                       entry
│  │     ├─ App.tsx                        routes only
│  │     ├─ config.ts                      the ONLY place that creates data + agent clients
│  │     ├─ routes/                        one file per screen
│  │     │  ├─ Home.tsx                    mic + chat + pakka dialog
│  │     │  ├─ Customers.tsx               customer balances
│  │     │  ├─ Suppliers.tsx               supplier dues
│  │     │  ├─ PartyLedger.tsx             one party's entries + WhatsApp reminder
│  │     │  ├─ Today.tsx                   daily summary
│  │     │  └─ Settings.tsx                Round 2
│  │     ├─ components/                    MicButton, ChatList, ConfirmCard, PakkaDialog, NavBar, PartyRow
│  │     ├─ hooks/                         useSpeech (Web Speech API), useEngine (the core loop)
│  │     ├─ state/store.ts                 chat + pending action
│  │     ├─ i18n/strings.ts                UI text
│  │     └─ styles/index.css               Tailwind
│  │
│  └─ api/                         JAIVIN  ── BACKEND (Hono server, Vercel) ──
│     ├─ package.json
│     └─ src/
│        ├─ app.ts                         mounts routes only
│        ├─ dev.ts                         local server :8787
│        ├─ vercel.ts                      Vercel entry
│        ├─ routes/
│        │  ├─ health.ts                   GET  /api/health
│        │  ├─ parse-l3.ts                 POST /api/parse-l3  {text, memory} → Envelope
│        │  ├─ advice.ts                   POST /api/advice    {question, summary} → {answer}
│        │  ├─ khata.ts                    GET  /k/:token      my-khata HTML page
│        │  └─ bill.ts                     POST /api/bill      bill photo → purchase (Round 2)
│        ├─ services/
│        │  ├─ gemini.ts                   Gemini calls (key + model from env only)
│        │  ├─ prompts.ts                  prompt text
│        │  └─ supabaseAdmin.ts            server-side Supabase (service key from env)
│        └─ pages/khataPage.ts             HTML template
│
├─ supabase/                       ANANYA  ── DATABASE ──
│  ├─ migrations/
│  │  ├─ 001_tables.sql            ANANYA  shops, shop_members, parties, items, transactions, payment_splits
│  │  ├─ 002_views.sql             ANANYA  party_balances, day_summary
│  │  ├─ 003_functions.sql         ANANYA  save_action(jsonb), undo_last(uuid)
│  │  └─ 004_rls.sql               ANANYA  row level security
│  └─ seed.sql                     ANANYA  demo shop, parties, items
│
├─ data/                           HARDIK  ── TEST AND DEMO DATA (not code) ──
│  ├─ README.md
│  ├─ test-sentences.json          HARDIK  30+ recorded sentences with expected results
│  └─ demo-sentences.json          HARDIK  exact live-demo lines, in order
│
└─ docs/
   ├─ README.md                    YASH    rules for adding docs
   ├─ PROGRESS.md                  YASH    index of the progress files below
   ├─ progress/
   │  ├─ yash.md                   YASH    each person: ONLY their own file
   │  ├─ tirth.md                  TIRTH   (done, next, blockers; update before every commit)
   │  ├─ ananya.md                 ANANYA
   │  ├─ jaivin.md                 JAIVIN
   │  └─ hardik.md                 HARDIK
   ├─ product/decisions.md         YASH    one line per decision
   ├─ core/                        YASH    parser notes, hit-rate log
   ├─ web/                         TIRTH   design notes
   ├─ data/                        ANANYA  schema notes, setup
   ├─ api/                         JAIVIN  route docs, prompts, deploy notes
   └─ pitch/                       HARDIK  slides.md, demo-script.md, qa.md, shopkeeper-quotes.md, tools.md
```

**Adding files.** You may add any new file or folder **inside your own paths** (a new component, route, query, migration, doc). A new top-level folder, a new package, or a file outside your paths needs Yash: ask in `requests/<you>.md`. A new document must agree with docs/product/PRD_SRS.md; if it conflicts, docs/product/PRD_SRS.md wins.

---

## 3. Ownership: may touch / must not touch

### Yash Jadhav: core engine and repo
- ✅ **May edit:** `packages/core/**`, all root files (incl. `docs/product/PRD_SRS.md`, `CLAUDE.md`, `.agent/**`), `.github/**`, `scripts/**`, `docs/README.md`, `docs/PROGRESS.md`, `docs/product/**`, `docs/core/**`, `docs/progress/yash.md`, `requests/yash.md`.
- ⛔ **Must not edit:** `apps/**`, `packages/data/**`, `packages/api-client/**`, `supabase/**`, `data/**`, other docs folders, others' request files.
- **Delivers:** `understand()` that passes the team's test sentences; stable contracts; merged `main` at every merge window.
- **When changing a contract:** announce "contract changed, pull main" in the team chat and list the change in the commit message.

### Tirth Bariya: frontend
- ✅ **May edit:** `apps/web/**`, `docs/web/**`, `docs/progress/tirth.md`, `requests/tirth.md`.
- ⛔ **Must not edit:** `packages/**` (core, data, api-client), `apps/api/**`, `supabase/**`, root files.
- **Uses (read-only):** `@vyapaar/core` (`understand`, `cardText`, `confirmQuestion`, `whatsappReminder`, types), `@vyapaar/data` (`getData`), `@vyapaar/api-client` (`createAgent`), all through `src/config.ts`.
- **Never:** import `@supabase/supabase-js` or call `fetch('/api/...')` from the app.
- **Delivers:** mic → card → Undo → pakka → ledger → reminder, on a phone; PWA installable; deployed URL. Round 2: Capacitor APK.

### Ananya Yadav: data
- ✅ **May edit:** `packages/data/**`, `supabase/**`, `docs/data/**`, `docs/progress/ananya.md`, `requests/ananya.md`.
- ⛔ **Must not edit:** `packages/core/**` (implement `DataPort` from `ports.ts` exactly as written), `apps/**`, `packages/api-client/**`, root files.
- **Rules from the SRS:** balances are a view, never a stored number; undo sets `status = 'undone'`, never deletes; a transaction and its splits are saved in one database function; RLS on every table.
- **Never:** edit a migration that already ran on the shared Supabase project; add a new numbered file instead. Share keys privately, not in git.
- **Delivers:** `getData({ useMock: false })` works with the same behaviour as `mock.ts`.

### Jaivin Vachhani: backend, AI (Gemini/Gemma), WhatsApp/UPI links
- ✅ **May edit:** `apps/api/**`, `packages/api-client/**`, `docs/api/**`, `docs/progress/jaivin.md`, `requests/jaivin.md`.
- ⛔ **Must not edit:** `packages/core/**` (return the `Envelope` exactly as in `schema.ts`, run `safetyCheck` on it), `apps/web/**`, `packages/data/**`, `supabase/**`, root files.
- **Never:** send the Gemini key or the Supabase service key to the browser; hard-code a model id (read `GEMINI_MODEL`).
- **Delivers:** `/api/parse-l3` returning valid Envelopes, `/api/advice`, `/k/:token` page with UPI button, deployed URL for `VITE_API_BASE`.

### Hardik Joshi: pitch, demo, test data, QA
- ✅ **May edit:** `data/**`, `docs/pitch/**`, `docs/progress/hardik.md`, `requests/hardik.md`.
- ⛔ **Must not edit:** any code under `packages/` or `apps/`, `supabase/`, root files.
- **Delivers:** 30 test sentences (10 Hinglish, 10 Hindi Devanagari, 10 Gujarati) in `data/test-sentences.json` by 3:45 PM; demo script, Q&A, 2 shopkeeper quotes, tools list; phone test bug list (bugs go in `requests/hardik.md` with the owner's name); backup demo video by 5:30 PM.

---

## 3b. Shared context across tools and teammates

**MANDATORY progress rule (every person, every agent):**
1. **After every `git pull origin main`:** read all five files in `docs/progress/` before writing any code, so you work from what teammates have finished.
2. **Before every push:** update your own `docs/progress/<your-name>.md` (what you did, what's next, blockers, contracts used) and commit it with your work.
3. Edit only your own progress file. Everyone gets the latest progress of everyone else with `git pull`.

- **Same rules in every tool:** `AGENTS.md` holds the rules. `CLAUDE.md` (Claude Code) and `.agent/rules/project.md` (Antigravity) only point to it; Codex and most other agents read `AGENTS.md` directly.
- **Progress travels through git:** each person's agent updates `docs/progress/<name>.md` before every commit (done, next, blockers, contracts used). Before starting, read all five progress files after `git pull origin main`, so you know what the others finished.
- **Why five files, not one:** a single shared progress file would be edited by everyone and conflict on every merge. `docs/PROGRESS.md` is only an index kept by Yash.

## 4. How the pieces connect

```
apps/web (Tirth)
  └─ understand(text, memory)          ← packages/core (Yash)
       route = 'card' | 'answer' ──────→ data.saveAction / balanceOf / todaySummary   ← packages/data (Ananya) → supabase (Ananya)
       route = 'l3' ───────────────────→ agent.parseL3 / advice                        ← packages/api-client (Jaivin) → apps/api (Jaivin) → Gemini
       needsConfirm ───────────────────→ "pakka?" dialog, then save
```
The contracts in `packages/core/src/schema.ts` and `ports.ts` are the only things two people share. Until Supabase or the API is ready, the app runs on `mock.ts` and stubbed routes, so nobody waits for anybody.

---

## 5. Git workflow

**Step 1: Yash only, before anyone else starts.** Give your AI agent the "Initial prompt" in section 6, or do it by hand:
```bash
unzip vyapaar-mitra-skeleton.zip && cd vyapaar-mitra
npm install && npm test && npm run build
git init -b main && git add . && git commit -m "Initial structure: core engine, contracts, mocks, ownership rules"
git remote add origin https://github.com/<owner>/vyapaar-mitra.git && git push -u origin main
```
Then on GitHub: add the four collaborators; put real usernames in `.github/CODEOWNERS`; protect `main` (require a pull request).

**Step 2: everyone else, once.**
```bash
git clone https://github.com/<owner>/vyapaar-mitra.git && cd vyapaar-mitra
npm install
cp .env.example apps/web/.env.local          # VITE_USE_MOCK=1 runs with no keys
git switch -c <your-name>                     # tirth | ananya | hardik | jaivin   (Yash uses yash)
npm run dev                                   # app on http://localhost:5173
```

**Every work session.**
```bash
git switch <your-name>
git pull origin main                          # always start from the latest main
npm install                                   # only if package-lock.json changed
cat docs/progress/*.md                        # MANDATORY: read everyone's progress first
```

**Every small piece of work (every 30 to 45 minutes).**
```bash
# first: update docs/progress/<your-name>.md (done, next, blockers)
npm run check-owners -- <your-name>           # must say ✔
npm test
git status                                    # check: only your paths
git add <your paths>
git commit -m "<area>: what changed"
git pull origin main
git push origin <your-name>
```
Open a pull request `<your-name> → main` using the template. Yash merges. Since nobody shares files, merges cannot conflict.

**Merge windows today:** 3:45, 4:30 and 5:15 PM. After each one, everyone runs `git pull origin main`. **Code freeze 5:30 PM.**

**If `check-owners` fails:** `git checkout origin/main -- <file>` for each listed file, then ask the owner.
**If `package-lock.json` changed and you are not Yash:** `git checkout origin/main -- package-lock.json`.
**Never** force-push, push to `main` directly, or commit `.env` files.

---

## 6. Prompts to give your AI agent

### Initial prompt (Yash, first, sets up the repo for everyone)
```text
You are setting up the shared repo for Vyapaar Mitra. Read docs/team/TEAM_TASKS.md, AGENTS.md and docs/product/PRD_SRS.md fully first.
1. Compare the folder tree on disk with docs/team/TEAM_TASKS.md section 2. Create any missing folder or file as a stub whose first line is an OWNER comment naming its owner. Do not invent other folders.
2. Check scripts/ownership.json and .github/CODEOWNERS match section 3 exactly.
3. Confirm docs/product/PRD_SRS.md is at the repo root, and that CLAUDE.md and .agent/rules/project.md point to AGENTS.md.
4. Run npm install, npm test, npm run build, and npm run dev:api then GET /api/health. Fix only files Yash owns; if a teammate's stub fails, report it.
5. Show me git status, then initialise git on main, commit "Initial structure: core engine, contracts, mocks, ownership rules", and stop before pushing so I can add the remote.
```

### Everyone's first prompt (replace the name)
```text
I am <Tirth Bariya | Ananya Yadav | Hardik Joshi | Jaivin Vachhani>. Read docs/team/TEAM_TASKS.md, AGENTS.md and docs/product/PRD_SRS.md fully before doing anything.
I may edit ONLY the paths listed for me in docs/team/TEAM_TASKS.md section 3. Every other file is read-only: never edit, reformat, move or delete it, even to fix an error. If I need a change outside my paths, write it in requests/<my-name>.md and stop.
Never change packages/core/src/schema.ts or ports.ts, never add dependencies, never touch package-lock.json, never commit keys.
Follow the product idea in docs/team/TEAM_TASKS.md section 0. Inside my paths I have freedom over design and implementation.
My first task: <paste your "Round 1 tasks" from section 7>.
Before suggesting a commit: update docs/progress/<my-name>.md, then run npm run check-owners -- <my-name> and npm test.
```

---

## 7. Round 1 tasks (today, by 5:30 PM)

**Yash**
1. Push the initial structure (section 5).
2. Add Hardik's sentences as they arrive; fix misses in `parse.ts` / `normalize.ts`; keep tests green; post "X of N handled locally, median Y ms" at every merge window.
3. Gujarati postpositions ("X ne aapya" = paid to X, "X e aapya" / "X pase thi" = from X); pack sizes (1 bori = 50 kg, 1 peti = 24 pkt).

**Tirth**
1. Run the app on mock data; restyle and improve every screen as you like (big touch targets, Noto Sans for Hindi and Gujarati).
2. Confirmation card with Undo for 10 s, "pakka?" dialog, "parsed in X ms by L1/L3" on each card.
3. Customers, Suppliers, Party ledger with WhatsApp reminder, Today.
4. PWA icons and Add to Home Screen on Android; deploy `apps/web` to Vercel. At 4:30 switch `VITE_USE_MOCK=0` once Ananya says Supabase is ready.

**Ananya**
1. Create the Supabase project; write `001`–`004` migrations and `seed.sql` (parties and items from `packages/core/src/memory.ts` plus more).
2. Implement every `DataPort` method in `supabase.ts` with the files in `queries/`; same behaviour as `mock.ts`.
3. Share URL and anon key privately with Tirth and Jaivin by 4:30; demo reset script in `supabase/`.

**Jaivin**
1. `services/gemini.ts` + `routes/parse-l3.ts`: valid Envelopes from Gemini with the JSON schema from `schema.ts`; test with 10 hard sentences.
2. `routes/advice.ts`; `routes/khata.ts` + `pages/khataPage.ts` with UPI button.
3. Deploy `apps/api` to Vercel; give Tirth the URL for `VITE_API_BASE`.

**Hardik**
1. 30 sentences in `data/test-sentences.json` by 3:45 (same fields as the example row).
2. Call 2 kirana owners for quotes; demo script, Q&A, tools list in `docs/pitch/`.
3. From 4:30: test on 2 Android phones; bugs in `requests/hardik.md` with the owner's name; backup video by 5:30.

| Time (IST) | Yash | Tirth | Ananya | Jaivin | Hardik |
| --- | --- | --- | --- | --- | --- |
| 3:15 | Push initial structure | Clone, run on mock | Clone, create Supabase project | Clone, get Gemini key | Clone, start sentences |
| 3:15–3:45 | Parser fixes | Screens | Migrations + seed | parse-l3 | 30 sentences |
| 3:45 | **Merge window** | | | | |
| 3:45–4:30 | Team sentences, misses | Ledger, Today, polish | DataPort on Supabase | advice + my-khata | Slides, quotes |
| 4:30 | **Merge window**, switch to real data | | | | |
| 4:30–5:15 | Edge cases | Deploy web | Fix data, reset script | Deploy api | Phone testing |
| 5:15 | **Last merge window** | | | | Backup video |
| 5:30 | **Code freeze.** Rehearse twice. | | | | |
