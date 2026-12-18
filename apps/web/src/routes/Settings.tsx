// OWNER: Tirth (apps/web). Thin Settings route composing ThemePicker, language, SoundSettings, PerfToggle, InstallButton.
import { useApp } from '../app/Providers';
import { Badge, Chip, Surface } from '../design/primitives';
import { useEngineState } from '../features/engine/store';
import { InstallButton } from '../features/settings/InstallButton';
import { PerfToggle } from '../features/settings/PerfToggle';
import { SoundSettings } from '../features/settings/SoundSettings';
import { ThemePicker } from '../features/settings/ThemePicker';
import { formatInr, type UiLang } from '../i18n/strings';

export default function Settings() {
  const { strings: s, uiLang, setUiLang } = useApp();
  const { memory } = useEngineState();
  const isMock = import.meta.env.VITE_USE_MOCK !== '0';

  const uiLangs: { id: UiLang; label: string }[] = [
    { id: 'hinglish', label: s.uiHinglish },
    { id: 'hi', label: s.uiHi },
    { id: 'gu', label: s.uiGu },
    { id: 'en', label: s.uiEn },
  ];

  return (
    <div className="ds-scroll ds-ruled-subtle h-full overflow-y-auto p-3.5 pb-8">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="ds-display px-1 text-2xl font-semibold" style={{ color: 'var(--ink)' }}>
          {s.settingsTitle}
        </h1>

        <Surface variant="frost" className="ds-reveal space-y-3 p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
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
            <SoundSettings />
          </div>

          <div className="border-t pt-4" style={{ borderColor: 'var(--line-subtle)' }}>
            <PerfToggle />
          </div>
        </Surface>

        <Surface variant="paper" className="ds-reveal p-4">
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.shopSection}
          </h2>
          <div className="divide-y text-sm" style={{ borderColor: 'var(--line-subtle)' }}>
            <div className="flex items-center justify-between py-2.5">
              <span style={{ color: 'var(--ink-muted)' }}>{s.shopNameLabel}</span>
              <span className="font-semibold">{memory?.shopName ?? s.loading}</span>
            </div>
            <div className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <span style={{ color: 'var(--ink-muted)' }}>{s.upiIdLabel}</span>
              <span className="font-medium">{memory?.upiId || s.notSet}</span>
            </div>
            <div className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
              <span style={{ color: 'var(--ink-muted)' }}>{s.confirmLimitLabel}</span>
              <span className="ds-money font-semibold">
                {memory ? formatInr(memory.confirmLimit) : s.loading}
              </span>
            </div>
          </div>
          <p className="mt-2.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {s.shopReadOnlyHint}
          </p>
        </Surface>

        <Surface variant="solid" className="ds-reveal space-y-2.5 p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            {s.installSection}
          </h2>
          <InstallButton />
        </Surface>

        <Surface variant="solid" className="ds-reveal flex items-center justify-between p-4 text-sm">
          <span style={{ color: 'var(--ink-muted)' }}>{s.connectionSection}</span>
          <Badge tone={isMock ? 'seal' : 'received'}>
            {isMock ? s.modeMock : s.modeLive}
          </Badge>
        </Surface>
      </div>
    </div>
  );
}
