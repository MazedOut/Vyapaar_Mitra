// OWNER: Tirth (apps/web). Thin Settings route composing ThemePicker, language, SoundSettings, PerfToggle, InstallButton.
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../app/Providers';
import { loadShopMemory } from '../features/engine/useEngine';
import { LanguageChips } from '../features/voice/LanguageChips';
import { Button, Chip, Surface } from '../design/primitives';
import { PaintedBand } from '../design/primitives/Editorial';
import { useEngineState } from '../features/engine/store';
import { InstallButton } from '../features/settings/InstallButton';
import { EmployeeModeCard } from '../features/settings/EmployeeModeCard';
import { LearnedList } from '../features/learning/LearnedList';
import { PerfToggle } from '../features/settings/PerfToggle';
import { SoundSettings } from '../features/settings/SoundSettings';
import { ThemePicker } from '../features/settings/ThemePicker';
import { formatInr, type UiLang } from '../i18n/strings';

export default function Settings() {
  const { strings: s, uiLang, setUiLang, closingTime, setClosingTime } = useApp();
  const { memory, memoryError, memoryLoading } = useEngineState();

  const uiLangs: { id: UiLang; label: string }[] = [
    { id: 'hinglish', label: s.uiHinglish },
    { id: 'hi', label: s.uiHi },
    { id: 'gu', label: s.uiGu },
    { id: 'en', label: s.uiEn },
  ];

  return (
    <div className="ds-scroll h-full overflow-y-auto">
      <PaintedBand className="-mb-2" />
      <div className="page settings space-y-5">
        <header className="island p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="ds-display text-[length:var(--heading)]">{s.settingsTitle}</h1>
              <p className="ds-editorial mt-2 text-lg" style={{ color: 'var(--text-muted)' }}>
                {memory?.shopName ?? s.appName}
              </p>
            </div>
            <Link to="/welcome" className="kj-btn-primary">
              <span>{s.welcomeLink}</span>
              <span className="kj-btn-arrow" aria-hidden="true">
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
              </span>
            </Link>
          </div>
        </header>

        <Surface variant="solid" className="ds-reveal space-y-3 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.themeSection}
          </h2>
          <ThemePicker />
        </Surface>

        <Surface variant="solid" className="ds-reveal space-y-5 p-4">
          <div>
            <div className="mb-2 text-sm font-semibold">{s.uiLangLabel}</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {uiLangs.map((opt) => (
                <Chip
                  key={opt.id}
                  active={uiLang === opt.id}
                  onClick={() => setUiLang(opt.id)}
                  className="ds-tap justify-center"
                >
                  {opt.label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="border-t pt-4" style={{ borderColor: 'var(--line-subtle)' }}>
            <div className="mb-2 text-sm font-semibold">{s.speechLangLabel}</div>
            <LanguageChips />
          </div>
          <div className="border-t pt-4" style={{ borderColor: 'var(--line-subtle)' }}>
            <SoundSettings />
          </div>

          <div className="border-t pt-4" style={{ borderColor: 'var(--line-subtle)' }}>
            <PerfToggle />
          </div>
        </Surface>

        <Surface variant="paper" className="ds-reveal p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.shopSection}
          </h2>
          {memoryError ? <Button variant="ghost" onClick={() => void loadShopMemory()}>{s.loadErrorTitle} · {s.retry}</Button>
            : memoryLoading ? <div className="ds-skeleton h-16" aria-label={s.loading} />
            : <div className="divide-y text-sm" style={{ borderColor: 'var(--line-subtle)' }}>
            <div className="flex flex-wrap gap-2 items-center justify-between py-2.5">
              <span style={{ color: 'var(--ink-muted)' }}>{s.shopNameLabel}</span>
              <span className="font-semibold">{memory?.shopName ?? s.loading}</span>
            </div>
            <div className="flex flex-wrap gap-2 items-center justify-between py-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <span style={{ color: 'var(--ink-muted)' }}>{s.upiIdLabel}</span>
              <span className="font-medium">{memory?.upiId || s.notSet}</span>
            </div>
            <div className="flex flex-wrap gap-2 items-center justify-between py-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <span style={{ color: 'var(--ink-muted)' }}>{s.confirmLimitLabel}</span>
              <span className="ds-money font-semibold">
                {memory ? formatInr(memory.confirmLimit) : s.loading}
              </span>
            </div>
            <label className="flex flex-wrap gap-2 items-center justify-between py-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <span style={{ color: 'var(--ink-muted)' }}>Closing time (auto daily summary)</span>
              <input
                type="time"
                value={closingTime}
                onChange={(e) => setClosingTime(e.target.value)}
                className="rounded border px-2 py-1 text-sm"
                style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
              />
            </label>
          </div>}
          <p className="mt-2.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {s.shopReadOnlyHint}
          </p>
        </Surface>

        <EmployeeModeCard />

        <Surface variant="solid" className="ds-reveal space-y-2.5 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.learnedTitle}
          </h2>
          <LearnedList />
        </Surface>

        <Surface variant="solid" className="ds-reveal space-y-2.5 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.installSection}
          </h2>
          <InstallButton />
        </Surface>
      </div>
    </div>
  );
}
