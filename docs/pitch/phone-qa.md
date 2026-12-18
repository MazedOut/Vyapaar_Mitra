<!-- OWNER: Hardik -->
# Vyapaar Mitra — Android Chrome Phone QA Checklist

**Target Device Profile**: Android phone (incl. budget ₹7,000 Android Chrome per SRS 5.2)  
**Test Mode**: Code audit completed on `apps/web` (18 Dec 2026); physical 2-phone live pass is marked `[PENDING DEPLOY / DEVICE]` until `apps/web` and `apps/api` are deployed to Vercel.

---

## 1. Pre-Deploy Code-Audit Findings (Logged in `requests/hardik.md` for Tirth)

| Area | Check | Code Audit Status | Issue Found & Logged |
| --- | --- | --- | --- |
| **PWA Install** | Manifest has 192x192 & 512x512 icons for Android "Add to Home Screen" | **FAIL (Blocker)** | `apps/web/vite.config.ts` sets `icons: []`; `apps/web/public/icons/` only has `README.txt`. Chrome will not trigger install prompt without real PNG icons. |
| **Speech Errors** | Mic permission denial (`not-allowed`), offline `network`, or unsupported browser handled cleanly | **FAIL** | `apps/web/src/hooks/useSpeech.ts` swallows `r.onerror` silently (`() => setListening(false)`). No toast/message tells the shopkeeper why mic stopped. |
| **Touch Targets** | All interactive buttons & controls >= 48px (SRS 5.2) | **PARTIAL FAIL** | `MicButton` mic icon is `h-16 w-16` (64px, good) but lacks `shrink-0`; text `<input>` has no `min-h-12`; `Home.tsx` language `<select>` (`px-2`) and `ConfirmCard.tsx` `Undo` link are < 48px tall. |
| **Scrolling** | Long lists scroll cleanly inside `flex-1 overflow-hidden` shell | **FAIL** | `App.tsx` wraps `<Routes>` in `<main className="flex-1 overflow-hidden">`, while `Customers.tsx`, `Suppliers.tsx`, and `PartyLedger.tsx` lack `h-full`, clipping vertical scroll on phones. |
| **Card Time & Balance** | Card shows entry timestamp (`cardTime(env)`); unknown party balance gives feedback | **FAIL** | `ConfirmCard.tsx` uses `new Date().toLocaleTimeString()` instead of `cardTime(msg.env)`; `useEngine.ts` silently ignores `query_balance` when `!a.party.id`. |
| **Network Resilience** | L3 API timeout/offline does not crash UI | **FAIL** | `useEngine.ts` calls `agent.parseL3()` / `agent.advice()` without `try/catch`. |

---

## 2. Live 2-Phone QA Test Checklist (Run at 4:30 PM on Deployed URL)

Mark `[PASS]` / `[FAIL]` on **Phone 1 (Mid-range Android Chrome)** and **Phone 2 (Budget Android Chrome)** once deployed:

### A. PWA & Installability
- [ ] Open deployed HTTPS URL in Android Chrome → browser offers **"Install app"** / **"Add to Home Screen"** banner.
- [ ] Launch from Home Screen icon → opens in `standalone` display mode (no Chrome URL bar), orange `#ea580c` theme bar visible.
- [ ] Offline reload check: toggle Airplane Mode after first load → shell loads cleanly from Service Worker cache.

### B. Microphone & Multilingual Speech Recognition
- [ ] Tap big orange `🎤` button → Android Chrome prompts for Microphone permission (`Allow while using the app`).
- [ ] Deny mic permission once → app shows clear Hinglish guidance to re-enable mic or type below (verify after Tirth's fix).
- [ ] **Hinglish (`en-IN` / `hi-IN`)**: Speak `"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"` → interim transcript updates live; final text parses to `sale` card (`UPI ₹50 + cash ₹40`) in < 1.5 s.
- [ ] **Hindi (`hi-IN`)**: Speak `"रमेश को दो किलो आटा उधार लिख दो"` → Devanagari renders cleanly (check Noto Sans fallback on older Android) and saves `sale` (`udhaar ₹80`).
- [ ] **Gujarati (`gu-IN`)**: Switch selector to `ગુજરાતી`, speak `"રમેશભાઈ એ ૫૦૦ રૂપિયા આપ્યા"` → Gujarati script renders without tofu boxes (`□□`) and records `payment_in` (`₹500`).

### C. Core Flows, Safety & Touch Usability
- [ ] **Pakka Dialog**: Speak `"Sharma ko 12000 payment"` → `PakkaDialog` appears cleanly above keyboard/bottom nav; `Haan` / `Nahi` buttons are easy to tap with thumb.
- [ ] **Soft Undo**: Tap `Undo` on `ConfirmCard` → entry marks undone and balance reverts accurately in `Grahak` / `Aaj`.
- [ ] **Scrolling**: Add 12+ entries or open `Grahak` / `PartyLedger` on a 360×640 viewport → list scrolls smoothly to the very last item without clipping behind `NavBar`.
- [ ] **Virtual Keyboard**: Tap `Ya yahan likho…` input → keyboard opens without hiding the submit flow or breaking `NavBar` layout (`h-dvh`).

### D. External Deep Links (WhatsApp & UPI)
- [ ] Open `Grahak` → tap `Ramesh Patel` → tap **`WhatsApp reminder bhejo`** → opens WhatsApp app with pre-filled Hinglish message, exact `₹` due, and UPI ID / `/k/:token` link.
- [ ] Open `/k/:token` customer khata page in Chrome → displays correct customer balance only, tap **Pay via UPI** → launches GPay / PhonePe / Paytm chooser with `pa`, `am`, and `cu=INR` filled.
