// OWNER: Tirth (apps/web). ThemePicker with live preview cards & circular View Transition reveal.
import { Check } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { useEngineState } from '../engine/store';
import { formatInr } from '../../i18n/strings';
import type { ThemeId } from '../../i18n/strings';

const SWATCHES: ThemeId[] = ['paper', 'onyx', 'midnight', 'kesar', 'mandi'];

export function ThemePicker() {
  const { memory } = useEngineState();
  const { theme, setTheme, strings: s } = useApp();

  const labelFor = (id: ThemeId) => {
    switch (id) {
      case 'paper': return { name: s.themePaper, desc: s.themePaperDesc };
      case 'onyx': return { name: s.themeOnyx, desc: s.themeOnyxDesc };
      case 'midnight': return { name: s.themeMidnight, desc: s.themeMidnightDesc };
      case 'kesar': return { name: s.themeKesar, desc: s.themeKesarDesc };
      case 'mandi': return { name: s.themeMandi, desc: s.themeMandiDesc };
    }
  };

  return (
    <div className="preview-list grid gap-3">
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
            className="ds-tap relative overflow-hidden rounded-[var(--radius-lg)] border-2 p-3 text-left transition-transform active:scale-[0.98]"
            style={{
              background: 'var(--surface-1)',
              borderColor: active ? 'var(--accent)' : 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <span aria-hidden="true" className="preview">
              <span className="ds-money text-xl">{memory ? formatInr(memory.confirmLimit) : s.appName}</span>
              <span className="preview-notes"><i/><i/><i/></span>
            </span>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold">{copy.name}</div>
                <div className="text-xs">{copy.desc}</div>
              </div>
              {active && (
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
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
