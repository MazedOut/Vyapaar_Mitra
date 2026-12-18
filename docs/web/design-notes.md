<!-- OWNER: Tirth (docs/web). Architecture & design system notes for Vyapaar Mitra apps/web. -->
# Vyapaar Mitra Web: Architecture & Design Notes

## 1. Architecture (`apps/web/src/`)
Routes (`src/routes/*.tsx`) stay thin and compose feature modules. `src/config.ts` is the **only** file creating `data` (`getData`) and `agent` (`createAgent`). No `@supabase/supabase-js` or `fetch('/api/...')` imports anywhere in `apps/web`.

```text
src/
  main.tsx                    mounts tokens.css, themes.css, base.css -> App
  App.tsx                     routes only (React.lazy + Suspense)
  config.ts                   sole creator of data + agent clients
  app/
    Providers.tsx             theme (5 themes + circular VT reveal + meta theme-color), i18n, sound, perf, onboarding, engine
    AppShell.tsx              mobile bottom nav, desktop 3-pane rail + LiveLedgerPanel, lazy CrystalBurst & OnboardingFlow
    ErrorBoundary.tsx         localized top-level recovery screen
  design/
    tokens.css                semantic tokens only (radii, shadows, blur, motion, surface/ink/accent/due/received/seal)
    themes.css                [data-theme="frosted|midnight|kesar|mandi"] palettes + circular View Transition rules
    base.css                  textures (inline SVG grain, ruled khata lines, aurora), keyframes, reduced-motion, lite-perf
    primitives/               Surface, Button, Chip, Badge, Sheet, Avatar, Amount, Skeleton, EmptyState, Ripple, Icons
    motion/                   springs (CSS linear()), useViewTransition, useReducedMotion, usePerfMode, CountUp, Stagger, CrystalBurst (lazy)
  features/
    engine/                   store (useSyncExternalStore), useEngine (understand -> safetyCheck -> L3/save/answer), EngineProvider
    voice/                    useSpeech, MicOrb (theme-morphing SVG orb + waveform ring), LanguageChips, VoiceBar
    cards/                    ConfirmCard (cardTime, CountUp, UndoRing, collapse, undone stamp), AnswerCard, UndoRing, PakkaSheet, HoldSeal (700 ms)
    parties/                  PartyList, PartyRow (swipe-to-remind + desktop button + VT morph), PartyAvatar (dues ring), PartyFilters
    ledger/                   LedgerBook (ruled paper, running balances), LedgerRow, ReminderBar (WhatsApp + lazy UPI QR), UpiQrCard
    today/                    HeroNumber, StatChips, Sparkline (SVG), SpeakSummary (speechSynthesis)
    onboarding/               OnboardingFlow (first-run skippable: language, mic permission, try one sentence)
    settings/                 ThemePicker (live preview cards), SoundSettings, PerfToggle, InstallButton
  audio/sound.ts              Web Audio synthesizer (10 sounds, reverb IR, 5 theme timbres)
  i18n/strings.ts             all user-visible text (hinglish default, hi, gu, en)
  routes/                     Home, Customers, Suppliers, PartyLedger, Today, Settings
```

## 2. Khata Paper × Onyx

Paper and Onyx follow the system until a manual pick. Midnight, Kesar and Mandi remain available. The browser bar and Settings previews read the same CSS variables as the page. Use solid surfaces for cards and frost for floating controls. Without backdrop filters or in lite mode glass becomes opaque.

Inter handles the interface, Source Serif 4 handles editorial copy and tabular money, and Noto covers Devanagari and Gujarati. Fonts swap with system fallbacks. Paper uses 600 weight and −0.03em display tracking, Onyx 480 and +0.015em. Reserve faint ink for decoration.

## 3. Core loop & Yash's v1.1 notes applied
- `useEngine` uses `isSaved(env)`, `understand()`, live `balanceOf()` + `safetyCheck()` for `over_credit_limit`, `agent.parseL3()`, `agent.advice(text, summary)`, `whatsappReminder()`, and refreshes `ShopMemory` after `new_party` saves.
- `ConfirmCard` shows `cardTime(env)`, `"parsed in X ms by L1/L3"`, staggered split chips, `CountUp` total, 10 s `UndoRing` (smooth height collapse on expiry when collapsed on Counter), and persists undone entries struck-through with an **Undone** stamp.
- `Undo` always routes through `undoEnvelope(memory)` -> `PakkaSheet` ("Last entry hata du, pakka?").
- `big_amount` confirmations use **`HoldSeal`**: 700 ms press-and-hold brass seal (with `navigator.vibrate`, hold `Enter` keyboard support, smooth cancel on early release).

## 4. Synthesized Web Audio (`src/audio/sound.ts`)
One lazily created `AudioContext` (supports `webkitAudioContext`), resumed on first user gesture, master gain capped at `0.25`, max voice cap, nodes disconnected after playback, fully wrapped in `try/catch`.

- **Sounds**: `micStart`, `micStop`, `thinking`, `success`, `moneyIn`, `udhaar`, `pakka` (with generated impulse-response reverb), `undo`, `error`, `nav`.
- **Theme timbres**: `paper` (wood and rustle), `onyx` (glass chime), `midnight` (deep chime), `kesar` (brass bell), `mandi` (wooden tick).

## 5. Performance, accessibility & device compatibility
- Only `transform` and `opacity` animated (`filter` sparingly on desktop orb).
- `document.hidden` pauses CSS aurora/orb animations and `requestAnimationFrame` loops (`CrystalBurst`, `CountUp`, orb waveform).
- Performance mode auto-detects `hardwareConcurrency <= 4`, `deviceMemory <= 4`, or slow first frame (>85 ms) and disables aurora drift, heavy `backdrop-filter` blur, hover lifts, and canvas bursts. Manual override (`Auto` / `Full` / `Lite`) in Settings.
- `prefers-reduced-motion` stops keyframes and collapses transitions to `1ms`.
- Feature detection for `SpeechRecognition` / `webkitSpeechRecognition` (disables the mic and keeps typing available), `speechSynthesis`, `startViewTransition`, `backdrop-filter` (`@supports not` solid fallback), `navigator.vibrate`, `localStorage`, CSS `linear()`, and `beforeinstallprompt` / iOS Safari standalone detection.
- Accessibility: visible focus rings, `aria-live="polite"` on Counter stage, `aria-labels` on all icon buttons, `>= 48px` touch targets, `Space` toggles mic on desktop, `Escape` closes sheets, hold `Enter` activates `HoldSeal`.
- Code splitting: all 6 routes, `CrystalBurst`, `OnboardingFlow`, and `UpiQrCard` (`qrcode.react`) are lazy-loaded.

### 1 · Introduce Paper and Onyx tokens, type and glass
White on blue measures 4.56 and white on cobalt 4.71. The QR uses dedicated high contrast tokens across all themes.

### 2 · Float navigation and Live Khata around the active route
One responsive navigation tree moves a single indicator by transform. Mobile controls clear the device insets. Desktop keeps the shop, language, theme and mode in the left rail and reads summary and customer balances in the right column.

### 3 · Build the voice Counter, glass orb and daily notes
Counter sales equal receipts plus new udhaar less repayments. The remaining notes show total receipts and new udhaar. Payment receipts trigger the lazy burst. Speech level controls the listening wave and unsupported browsers keep the text input.

### 4 · Restyle receipts and protect press-and-hold confirmations
The modal dialog traps focus. Hold Enter or press the brass seal continuously for 700 ms. Cancellation, hidden tabs and lost focus stop a pending hold. Receipts retain their parsing time across Pakka. Undo remains available through history and voice after the ten-second Counter window.

### 5 · Redesign party lists, WhatsApp review and notebook ledger
Pull down at the top to reload. Credit progress only appears with a real credit limit. Review opens individual drafts for outstanding balances without sending messages. Supplier wording reflects money the shop owes. Ledger running totals start from the full balance and work back through the newest 50 entries.

### 6 · Rebuild Today and Settings with live theme previews
Today compares UPI, cash and card receipts in display order. The sparkline represents categories, since DaySummary supplies no hourly series. Preview cards show the current confirmation threshold. Installation prompts are captured at app startup.

### 7 · Add full-screen onboarding, illustrated states and themed audio
The first-run dialog offers a skippable mic request and editable speech or text. Only Send submits through processInput. On Paper a short filtered rustle accompanies a wood tone. Onyx uses a lower fundamental with a quiet glass partial.

### 8 · Browser layout, contrast and performance audit
Ran headless Chrome audit (`apps/web/audit.mjs`, zero extra dependencies) across Paper and Onyx at 360, 768 and 1440 px covering onboarding, Counter, credit card, HoldSeal (early-release cancel + 900 ms Enter hold), Pakka undo, Customers, LedgerBook, Suppliers, Today, Settings, history, theme switch and Lite mode: 0 failures, 0 console errors, 0 overflow/target issues, all fonts loaded (`Inter`, `Source Serif 4`, `Noto Sans Devanagari`, `Noto Sans Gujarati`). Minimum contrast: Paper 4.566:1, Onyx 4.71:1, Lite 5.88:1. Lite mode verified `backdropFilter: none`, aurora hidden and sticky-note rotation cleared. Visual screenshot inspection tightened `ReminderBar` buttons to stay single-line at 360 px and pluralized `entriesLabel` (`1 entry`). Zero raw hex, zero `any`, zero forbidden imports in `src/**/*.{ts,tsx}`.
