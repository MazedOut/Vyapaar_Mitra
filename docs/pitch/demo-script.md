<!-- OWNER: Hardik -->
# Vyapaar Mitra — Round 1 Live Demo Runbook

**Target Slot**: Round 1 Pitch (5:00 total; Demo window `1:25 – 2:45`, 80 seconds)  
**Source of Truth for Lines**: `data/demo-sentences.json`  
**Technical Runbook & Env Vars**: `docs/DEMO.md` (single command: `npm run demo`)

---

## 1. Pre-Demo Setup Checklist (Do 15 Minutes Before Pitch)

1. **Start Stack & Check Health**:
   - Run **`npm run demo`** at repo root (starts API on `:8787` + Vite web app on `:5173` together).
   - Check `http://localhost:8787/api/health` — confirms `data: supabase` (or automatic `data: demo` fallback), `L2 Gemma` (`ollama run gemma3:4b "ok"` to warm once!), and `L3 Gemini` (`gemini-3.1-flash-lite`).
   - If using `DATA_MODE=demo`, restarting `npm run demo` resets the shop cleanly. Complete or skip the first-run **`OnboardingFlow`** (language, mic permission) *before* stepping on stage so the Counter (`MicOrb`) screen is immediately ready.
2. **Verify Demo Data Loaded (`supabase/seed.sql` / `DATA_MODE=demo`)**:
   - **Customers**: `Ramesh Patel` (`ramesh`, **opening due ₹1,240**, `creditLimit: 2000`), `Suresh Shah`, `Meena Ben`, `Kamla Devi` (+ seeded history across 14 days)
   - **Suppliers**: `Sharma Traders` (`sharma`), `Patel Wholesale`
   - **Items**: `Sugar` (`cheeni`, sell ₹45/kg, buy ₹42/kg), `Rice` (₹60/kg), `Wheat flour` (₹40/kg), `Toor dal` (₹140/kg), `Fortune oil` (₹150/l), `Maggi` (₹14/pkt), `Parle-G` (₹10/pkt), `Milk` (₹66/l), `Tea` (₹500/kg)
   - **Shop Settings**: `shopName: "Shree Ganesh Kirana"`, `upiId: "ganeshkirana@upi"`, `confirmLimit: 5000`
3. **Devices & Connectivity**:
   - **Primary Device**: Android phone in Chrome (installed PWA or deployed Vercel URL), connected to phone hotspot (more reliable than venue Wi-Fi), **Do Not Disturb ON**, screen brightness 100%, auto-lock 5 min.
   - **Cast / Mirror**: Cast phone screen (scrcpy / Chrome DevTools inspect / Meet share) onto the projector laptop OR run Chrome mobile-emulated tab on presentation laptop as hot standby.
   - **Language Selector**: Set **`LanguageChips`** on the Counter screen to **`Hinglish` (`en-IN`)** or **`हिंदी` (`hi-IN`)** (test both beforehand in the venue noise level!). Set theme in Settings (`frosted` or `kesar` light themes project best on bright screens; `sound` optional — mute phone media volume if venue speaker echoes).
   - **Clipboard Standby**: Keep the 3 demo lines copied in a quick note/clipboard in case the venue is too loud for the mic.

---

## 2. Exact Sentences to Speak (In Order)

| Step | What to Speak (Verbatim) | Expected UI & Engine Behavior | What Presenter Points Out to Judges |
| --- | --- | --- | --- |
| **1** | **`"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"`** | L1 parses in < 1 ms → `sale` (`Ramesh Patel`, `Sugar 2 kg ₹90`, `UPI ₹50 + cash ₹40`). **`ConfirmCard`** appears with `cardTime(env)`, `L1 · X ms`, `CountUp` total, and 10-second draining **`UndoRing`**. | *"Zero forms. Price looked up from shop memory, ₹90 calculated, ₹50 UPI + ₹40 cash split automatically, saved with a 10-second Undo ring."* |
| **2** | **`"Ramesh ka kitna baaki?"`** | L1 routes to `answer` (`query_balance`). **`AnswerCard`** shows `"Ramesh Patel ka ₹1,240 baaki hai"` (or `₹1,280` if line 1 used udhaar!). **Zero DB writes.** Optional: tap **`WhatsApp bhejo`** / **`UPI se pay`** or open `Grahak` -> `Ramesh Patel` -> ruled **`LedgerBook`** + **`ReminderBar`** + lazy **UPI QR**. | *"Mitra knows a question from a sale—nothing is saved to the ledger. One tap sends a WhatsApp reminder with a pre-filled UPI pay link or QR."* |
| **3** | **`"Sharma ko 12000 payment"`** | L1 detects `payment_out` (`₹12,000` > `₹5,000` `confirmLimit`) → opens **`PakkaSheet`**: `"₹12,000 Sharma Traders ko, pakka?"` with **`HoldSeal`** (700 ms press-and-hold brass seal + accessible Confirm button) and `Nahi`. **Press & hold the seal for ~1 second** (or hold `Enter` on laptop) until it turns green to commit. | *"Above ₹5,000, deterministic safety code—not the AI—stops and demands a 700 ms press-and-hold 'pakka?' seal so no pocket tap can write ₹12,000 by mistake."* |

*(Bonus lines if time remains during Q&A)*:  
- `"Sharma ko order bhejo 2 bori cheeni aur 5 litre tel"` → WhatsApp order draft with `2 bori = 100 kg × ₹42` estimate.  
- `"Diwali pe kya extra rakhu?"` → routes to `l3` (Gemini `gemini-3.1-flash-lite` advisor, with offline data-backed fallback if unconfigured) and returns Hinglish advice with **nothing saved**.

---

## 3. Who Speaks When (Team Choreography)

| Time | Speaker | Role / Action |
| --- | --- | --- |
| `0:00 – 1:25` | **Hardik** | Intro, shopkeeper story, and problem with labeled numbers (Slides 1–2) |
| `1:25 – 2:45` | **Hardik** (narrating) + **Tirth** (holding phone / running live demo) | Live 3-line demo on Android phone cast to projector (Slide 3) |
| `2:45 – 4:05` | **Yash** (or Hardik + Yash split) | Why we beat Khatabook/WhatsApp bots + 3-layer AI architecture & safety rules (Slides 4–5) |
| `4:05 – 5:00` | **Hardik** | Round 2 & Finale roadmap, impact, tools acknowledgement, close (Slides 6–8) |
| `Q&A` | **All 5** (routed by topic) | **Yash**: parser/contracts · **Tirth**: PWA/UI · **Ananya**: Supabase/RLS · **Jaivin**: Gemini/API · **Hardik**: product/market/QA |

---

## 4. Backup Video Plan (Record by 5:15 PM, Freeze by 5:30 PM)

- **Owner**: Hardik + Tirth
- **Format**: 1080p MP4 screen recording on Android phone (portrait side-by-side or framed with clean background, crisp audio narration, **~60 seconds** total showing all 3 demo lines + `PakkaDialog` + `PartyLedger` WhatsApp link).
- **Storage**: Saved locally on **two** laptops (`Desktop/vyapaar-mitra-backup-demo.mp4` — outside git!) AND loaded in VLC/browser tab ready to Alt+Tab immediately. Never rely on YouTube/Drive streaming during the pitch.

---

## 5. Failure Contingency Playbook

| Failure Scenario | Immediate Action on Stage (No Panic, < 3 Seconds) |
| --- | --- |
| **Mic / Web Speech API fails or venue is too loud** | Say *"Let me use the counter's noisy-shop text fallback"* → paste/type the exact line in `MicButton`'s text input and hit Enter. The **exact same `understand()` pipeline** runs in < 1 ms. |
| **Venue Wi-Fi drops** | Switch to pre-connected **phone hotspot**. If offline completely, run **`npm run demo`** locally — API automatically falls back to **`DATA_MODE=demo`** (seeded in-memory shop) and L1 parsing, saving, undo, balances, links, and offline advice all work with zero internet! |
| **Backend API (`/api/parse-l3` or `/api/advice`) times out** | Skip the optional Q&A bonus line (or let automatic offline advice fallback reply). All 3 core demo lines run on Layer 1 without calling Gemini or Gemma. |
| **Phone screen-cast freezes** | Alt+Tab immediately to the **pre-loaded backup MP4 video** (`vyapaar-mitra-backup-demo.mp4`) and narrate over it cleanly. |
