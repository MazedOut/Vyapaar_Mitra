<!-- OWNER: Hardik -->
# Vyapaar Mitra — Android Chrome Phone QA Checklist

**Target Device Profile**: Android phone (incl. budget ₹7,000 Android Chrome per SRS 5.2)  
**Test Mode**: Automated browser audit (`apps/web/audit.mjs`) verified Paper × Onyx across `360/768/1440 px` (0 overflow/target/console errors, min contrast 4.566:1 Paper / 4.71:1 Onyx / 5.88:1 Lite) + 11-task hardening pass (`08932c5`); physical 2-phone HTTPS Chrome mic pass remains `[PENDING DEPLOY / HTTPS]` (note: Chrome blocks mic on `http://192.168.x.x`, use Vercel HTTPS or `npx localtunnel --port 5173`).

---

## 1. Pre-Deploy Code-Audit Status (Updated after `06a38d9`)

| Area | Check | Code Audit Status | Verified Details |
| --- | --- | --- | --- |
| **PWA Install** | Manifest has 192x192, 512x512, maskable PNG icons + SW caching | **PASS (Fixed in `06a38d9`)** | `apps/web/vite.config.ts` registers `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` + Workbox Google Fonts cache; `npm run build` emits `dist/manifest.webmanifest` & `dist/sw.js` cleanly. |
| **Speech Errors** | Mic permission denial (`not-allowed`), offline `network`, silence, or unsupported browser handled cleanly | **PASS (Fixed in `06a38d9`)** | `apps/web/src/features/voice/useSpeech.ts` maps `permission`, `network`, `no_match`, `silence`, `generic` and cleans up timers/abort on unmount; hides `MicOrb` and shows Chrome hint if unsupported. |
| **Touch Targets & Fonts** | >= 48px touch targets; Devanagari & Gujarati fonts loaded | **PASS (Fixed in `06a38d9`)** | `LanguageChips`, `MicOrb`, `VoiceBar`, `HoldSeal` (112px ring), `UndoRing`, `AppShell` nav meet >= 48px targets; `index.html` loads `Fraunces`, `Noto Sans`, `Noto Sans Devanagari`, `Noto Sans Gujarati`. |
| **Scrolling & Safe Layout** | Long lists scroll cleanly inside mobile shell | **PASS (Fixed in `06a38d9`)** | `AppShell` + `PartyList` + `LedgerBook` scroll cleanly; desktop renders 3-pane rail + `LiveLedgerPanel`. |
| **Card Time, Balance & Pakka** | Card uses `cardTime(env)`, unknown party handled, live `over_credit_limit` | **PASS (Fixed in `06a38d9`)** | `ConfirmCard` uses `cardTime(env)` + 10 s `UndoRing`; `useEngine` handles `!a.party.id` (`s.partyLookupFailed`) and checks live `balanceOf()` before `safetyCheck()`. |
| **Network Resilience** | L3 API timeout/offline does not crash UI | **PASS (Fixed in `06a38d9`)** | `useEngine.ts` wraps `processInput` and `commitEnvelope` in `try/catch` with `s.engineFailed` error card + sound. |

---

## 2. Live 2-Phone QA Test Checklist (Run on Deployed Vercel URL)

Mark `[PASS]` / `[FAIL]` on **Phone 1 (Mid-range Android Chrome)** and **Phone 2 (Budget Android Chrome)** once deployed:

### A. PWA, Onboarding & Installability
- [ ] Open deployed HTTPS URL in Android Chrome → complete or skip **`OnboardingFlow`** (language, mic permission, try-one-sentence).
- [ ] Open Settings → tap **`InstallButton`** (or Chrome menu **"Add to Home Screen"**) → installs cleanly with Mitra icon.
- [ ] Launch from Home Screen icon → opens in `standalone` display mode with matching `theme-color` across all 4 themes (`frosted`, `midnight`, `kesar`, `mandi`).
- [ ] Offline reload check: toggle Airplane Mode after first load → shell loads cleanly from Service Worker cache.

### B. Microphone & Multilingual Speech Recognition
- [ ] Tap **`MicOrb`** → Android Chrome prompts for Microphone permission (`Allow while using the app`).
- [ ] Deny mic permission once → app surfaces the `'permission'` error state clearly and allows typing via `VoiceBar`.
- [ ] **Hinglish (`en-IN` / `hi-IN`)**: Speak `"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"` → waveform ring animates, `ConfirmCard` renders `Sugar 2 kg ₹90 · UPI ₹50 + cash ₹40` with `L1 · X ms` and 10 s draining `UndoRing`.
- [ ] **Hindi (`hi-IN`)**: Speak `"रमेश को दो किलो आटा उधार लिख दो"` → Devanagari renders cleanly with `Noto Sans Devanagari` (no tofu boxes) and saves `sale` (`udhaar ₹80`).
- [ ] **Gujarati (`gu-IN`)**: Switch `LanguageChips` to `ગુજરાતી`, speak `"રમેશભાઈ એ ૫૦૦ રૂપિયા આપ્યા"` → Gujarati script renders cleanly (`Noto Sans Gujarati`) and records `payment_in` (`₹500`).

### C. Core Flows, HoldSeal, Performance & Touch Usability
- [ ] **HoldSeal (`big_amount`)**: Speak `"Sharma ko 12000 payment"` → `PakkaSheet` opens with **`HoldSeal`**. Confirm quick accidental tap does *not* commit; **700 ms press-and-hold** fills ring, vibrates, plays `pakka` chime, and saves.
- [ ] **Soft Undo**: Tap **`UndoRing`** on `ConfirmCard` → `PakkaSheet` asks `"Last entry hata du, pakka?"` → tap `Haan` → entry strikes through with **Undone** stamp and balance reverts.
- [ ] **Budget Phone Perf Mode**: On low-RAM/<=4-core Android phone, verify `Lite` perf mode auto-triggers (or toggle in Settings) and scrolling/typing stays smooth without jank.
- [ ] **Virtual Keyboard & Scrolling**: Open `PartyList` (`Grahak`) and `LedgerBook` (`PartyLedger`) on 360×640 viewport → scrolls cleanly to bottom item; typing in `VoiceBar` does not clip behind keyboard.

### D. External Deep Links (WhatsApp & UPI)
- [ ] Open `Grahak` → swipe-to-remind on `Ramesh Patel` (or open `PartyLedger` -> sticky `ReminderBar`) → **`WhatsApp`** opens `wa.me` with pre-filled Hinglish message, exact `₹` due, and UPI / `/k/:token` link.
- [ ] Tap **UPI QR** (`UpiQrCard`) on `PartyLedger` → QR code renders cleanly; `/k/:token` page opens GPay / PhonePe / Paytm with `pa`, `am`, and `cu=INR` filled.
