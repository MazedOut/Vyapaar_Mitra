<!-- OWNER: Tirth. Only Tirth (or Tirth's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Tirth

## Now
- Done — Add full-screen onboarding, illustrated states and themed audio
- Next — Browser layout, contrast and performance audit
- Blockers — None for frontend.
- Contracts — config.ts data and agent clients, core schema and ports.

## Log
- 2026-12-18 · Paper × Onyx 7 · Add full-screen onboarding, illustrated states and themed audio · apps/web and docs · core v1.1
- 2026-12-18 · Paper × Onyx 6 · Rebuild Today and Settings with live theme previews · apps/web and docs · core v1.1
- 2026-12-18 · Paper × Onyx 5 · Redesign party lists, WhatsApp review and notebook ledger · apps/web and docs · core v1.1
- 2026-12-18 · Paper × Onyx 4 · Restyle receipts and protect press-and-hold confirmations · apps/web and docs · core v1.1
- 2026-12-18 · Paper × Onyx 3 · Build the voice Counter, glass orb and daily notes · apps/web and docs · core v1.1
- 2026-12-18 · Paper × Onyx 2 · Float navigation and Live Khata around the active route · apps/web and docs · core v1.1
- 2026-12-18 · Paper × Onyx 1 · Introduce Paper and Onyx tokens, type and glass · apps/web and docs · core v1.1
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-18 16:50 · Full redesign pass with new modular architecture (`app/`, `design/`, `features/`, `audio/`, `i18n/`), 4 semantic themes (`frosted`, `midnight`, `kesar`, `mandi`) with circular View Transition reveal and dynamic `theme-color`, synthesized Web Audio engine (10 sounds, 4 theme timbres, reverb IR), Counter with aurora + theme-morphing `MicOrb` + waveform ring + rotating prompts, `ConfirmCard` (`cardTime`, `CountUp`, `UndoRing` 10 s drain + collapse, undone stamp), `PakkaSheet` + 700 ms `HoldSeal` (haptics + hold Enter), `PartyList` (dues ring, debounced search, filters, swipe-to-remind + desktop fallback), `LedgerBook` (ruled paper, running balances, sticky `ReminderBar` + lazy UPI QR), `Today` (`HeroNumber`, `StatChips`, SVG `Sparkline`, `SpeakSummary`), `OnboardingFlow`, `Settings` (`ThemePicker`, `SoundSettings`, `PerfToggle`, `InstallButton`), lazy `CrystalBurst`, maskable PNG PWA icons, and updated `docs/web/design-notes.md`. Also satisfies Hardik's 5 Android QA items in `requests/hardik.md`. · apps/web/**, docs/web/design-notes.md, docs/progress/tirth.md · schema.ts, ports.ts v1.1
- 2026-12-18 16:28 · Initial P0 Frosted Khata build on mock data. · apps/web/**, docs/web/design-notes.md, docs/progress/tirth.md, requests/tirth.md · schema.ts, ports.ts v1.1
