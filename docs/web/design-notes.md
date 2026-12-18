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
    Providers.tsx             theme (4 themes + circular VT reveal + meta theme-color), i18n, sound, perf, onboarding, engine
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
  audio/sound.ts              Web Audio synthesizer (10 sounds, reverb IR, 4 theme timbres)
  i18n/strings.ts             all user-visible text (hinglish default, hi, gu, en)
  routes/                     Home, Customers, Suppliers, PartyLedger, Today, Settings
```

## 2. Theme system (WCAG AA >= 4.5:1 text contrast)
Default follows `prefers-color-scheme` (`light` -> `frosted`, `dark` -> `midnight`); manual picks persist safely in `localStorage` (`try/catch`), update `<meta name="theme-color">`, and animate via `document.startViewTransition` circular reveal from the tapped swatch (instant cross-fade fallback).

| Theme | `--surface-1` | `--ink` | `--accent` / `--accent-ink` | `--due` | `--received` | `--seal` | Visual signature |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `frosted` | `#F3F8FB` | `#0A1A2A` | `#38B6D8` / `#086580` | `#B9311F` | `#11744D` | `#7D5D1E` | Etched ice glass, cold grain, ruled lines, ice sphere orb |
| `midnight` | `#0B1622` | `#ECF4FA` | `#4CC9EA` / `#7AD8F2` | `#FF8A75` | `#4AD69D` | `#E5C16E` | Ink navy, rim-light borders, moon crescent orb |
| `kesar` | `#FBF3E4` | `#321218` | `#E8891C` / `#7A1F2B` | `#A62222` | `#1C6B46` | `#7A1F2B` | Warm paper, indigo block-print corners, saffron sun orb |
| `mandi` | `#EEF4EA` | `#102B1C` | `#1D5B3A` / `#1D5B3A` | `#B2341F` | `#16623B` | `#7A570B` | Sage paper, turmeric accents, leaf dividers, leaf orb |

Typography pairs `Fraunces` (headings & tabular rupee figures) with `Noto Sans`, `Noto Sans Devanagari`, and `Noto Sans Gujarati` (`font-display: swap` + full system fallbacks).

## 3. Core loop & Yash's v1.1 notes applied
- `useEngine` uses `isSaved(env)`, `understand()`, live `balanceOf()` + `safetyCheck()` for `over_credit_limit`, `agent.parseL3()`, `agent.advice(text, summary)`, `whatsappReminder()`, and refreshes `ShopMemory` after `new_party` saves.
- `ConfirmCard` shows `cardTime(env)`, `"parsed in X ms by L1/L3"`, staggered split chips, `CountUp` total, 10 s `UndoRing` (smooth height collapse on expiry when collapsed on Counter), and persists undone entries struck-through with an **Undone** stamp.
- `Undo` always routes through `undoEnvelope(memory)` -> `PakkaSheet` ("Last entry hata du, pakka?").
- `big_amount` confirmations use **`HoldSeal`**: 700 ms press-and-hold brass seal (with `navigator.vibrate`, hold `Enter` keyboard support, smooth cancel on early release).

## 4. Synthesized Web Audio (`src/audio/sound.ts`)
One lazily created `AudioContext` (supports `webkitAudioContext`), resumed on first user gesture, master gain capped at `0.25`, max voice cap, nodes disconnected after playback, fully wrapped in `try/catch`.

- **Sounds**: `micStart`, `micStop`, `thinking`, `success`, `moneyIn`, `udhaar`, `pakka` (with generated impulse-response reverb), `undo`, `error`, `nav`.
- **Theme timbres**: `frosted` (crisp glass), `midnight` (deep chime), `kesar` (brass bell), `mandi` (wooden tick).

## 5. Performance, accessibility & device compatibility
- Only `transform` and `opacity` animated (`filter` sparingly on desktop orb).
- `document.hidden` pauses CSS aurora/orb animations and `requestAnimationFrame` loops (`CrystalBurst`, `CountUp`, orb waveform).
- Performance mode auto-detects `hardwareConcurrency <= 4`, `deviceMemory <= 4`, or slow first frame (>85 ms) and disables aurora drift, heavy `backdrop-filter` blur, hover lifts, and canvas bursts. Manual override (`Auto` / `Full` / `Lite`) in Settings.
- `prefers-reduced-motion` stops keyframes and collapses transitions to `1ms`.
- Feature detection for `SpeechRecognition` / `webkitSpeechRecognition` (cleanly hides orb and shows Chrome hint), `speechSynthesis`, `startViewTransition`, `backdrop-filter` (`@supports not` solid fallback), `navigator.vibrate`, `localStorage`, CSS `linear()`, and `beforeinstallprompt` / iOS Safari standalone detection.
- Accessibility: visible focus rings, `aria-live="polite"` on Counter stage, `aria-labels` on all icon buttons, `>= 48px` touch targets, `Space` toggles mic on desktop, `Escape` closes sheets, hold `Enter` activates `HoldSeal`.
- Code splitting: all 6 routes, `CrystalBurst`, `OnboardingFlow`, and `UpiQrCard` (`qrcode.react`) are lazy-loaded.
