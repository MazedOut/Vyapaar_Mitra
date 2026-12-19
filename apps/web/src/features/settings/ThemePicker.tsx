// OWNER: Tirth (apps/web). ThemePicker with Parchment & Night live preview cards + circular View Transition reveal.
import { Check } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { formatInr, type ThemeId } from '../../i18n/strings';
import { useEngineState } from '../engine/store';

const SWATCHES: ThemeId[] = ['parchment', 'night'];

export function ThemePicker() {
  const { memory } = useEngineState();
  const { theme, setTheme, strings: s } = useApp();

  const labelFor = (id: ThemeId) =>
    id === 'parchment'
      ? { name: s.themeParchment, desc: s.themeParchmentDesc }
      : { name: s.themeNight, desc: s.themeNightDesc };

  return (
    <div className="preview-list grid gap-3 sm:grid-cols-2">
      {SWATCHES.map((id) => {
        const active = theme === id;
        const copy = labelFor(id);
        return (
          <button
            key={id}
            data-theme={id}
            type="button"
            aria-pressed={active}
            onClick={(ev) => {
              const rect = ev.currentTarget.getBoundingClientRect();
              setTheme(id, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
            }}
            className="ds-tap relative overflow-hidden rounded-[var(--radius-lg)] border p-4 text-left transition-transform active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: active ? 'var(--accent-border)' : 'var(--hairline)',
              color: 'var(--text)',
            }}
          >
            <span aria-hidden="true" className="preview">
              <span className="ds-display ds-money text-2xl">
                {memory ? formatInr(memory.confirmLimit) : s.appName}
              </span>
              <span className="preview-notes"><i /><i /><i /></span>
            </span>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold">{copy.name}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{copy.desc}</div>
              </div>
              {active && (
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{ background: 'var(--dark-fill)', color: 'var(--dark-on-fill)' }}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
