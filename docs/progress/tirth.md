<!-- OWNER: Tirth. Only Tirth (or Tirth's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Tirth

## Now
- Working on: Redesign pass complete — new architecture, 4 WCAG-AA themes (`frosted`, `midnight`, `kesar`, `mandi`), synthesized Web Audio engine, Counter `MicOrb`, `HoldSeal`, `UndoRing`, `LedgerBook`, `PartyList` with dues rings & swipe-to-remind, `Today` sparkline & read-aloud, `ThemePicker` live previews, and skippable `OnboardingFlow`.
- Next:
  1. Walk through demo sentences (`Ramesh ko 2 kilo cheeni udhaar`, `Sharma ko 15000 payment`, `Last wala galat tha`), switch all 4 themes in Settings, and verify Android/desktop layouts.
  2. Switch `VITE_USE_MOCK=0` once Ananya shares Supabase credentials and deploy `apps/web` to Vercel.
- Blocked by: nothing blocking frontend. (Optional Round 2 requests logged in `requests/tirth.md`.)

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-18 16:50 · Full redesign pass with new modular architecture (`app/`, `design/`, `features/`, `audio/`, `i18n/`), 4 semantic themes (`frosted`, `midnight`, `kesar`, `mandi`) with circular View Transition reveal and dynamic `theme-color`, synthesized Web Audio engine (10 sounds, 4 theme timbres, reverb IR), Counter with aurora + theme-morphing `MicOrb` + waveform ring + rotating prompts, `ConfirmCard` (`cardTime`, `CountUp`, `UndoRing` 10 s drain + collapse, undone stamp), `PakkaSheet` + 700 ms `HoldSeal` (haptics + hold Enter), `PartyList` (dues ring, debounced search, filters, swipe-to-remind + desktop fallback), `LedgerBook` (ruled paper, running balances, sticky `ReminderBar` + lazy UPI QR), `Today` (`HeroNumber`, `StatChips`, SVG `Sparkline`, `SpeakSummary`), `OnboardingFlow`, `Settings` (`ThemePicker`, `SoundSettings`, `PerfToggle`, `InstallButton`), lazy `CrystalBurst`, maskable PNG PWA icons, and updated `docs/web/design-notes.md`. Also satisfies Hardik's 5 Android QA items in `requests/hardik.md`. · apps/web/**, docs/web/design-notes.md, docs/progress/tirth.md · schema.ts, ports.ts v1.1
- 2026-12-18 16:28 · Initial P0 Frosted Khata build on mock data. · apps/web/**, docs/web/design-notes.md, docs/progress/tirth.md, requests/tirth.md · schema.ts, ports.ts v1.1
