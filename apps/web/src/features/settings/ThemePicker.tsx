// OWNER: Tirth (apps/web). ThemePicker with live preview cards & circular View Transition reveal.
import { Check } from 'lucide-react';
import { useApp } from '../../app/Providers';
import type { ThemeId } from '../../i18n/strings';

interface SwatchMeta {
  id: ThemeId;
  bg: string;
  card: string;
  ink: string;
  accent: string;
  due: string;
  received: string;
  seal: string;
}

const SWATCHES: SwatchMeta[] = [
  { id: 'frosted', bg: '#F3F8FB', card: '#FFFFFF', ink: '#0A1A2A', accent: '#38B6D8', due: '#B9311F', received: '#11744D', seal: '#B08A3E' },
  { id: 'midnight', bg: '#0B1622', card: '#142638', ink: '#ECF4FA', accent: '#4CC9EA', due: '#FF8A75', received: '#4AD69D', seal: '#E5C16E' },
  { id: 'kesar', bg: '#FBF3E4', card: '#FFFBF2', ink: '#321218', accent: '#E8891C', due: '#A62222', received: '#1C6B46', seal: '#7A1F2B' },
  { id: 'mandi', bg: '#EEF4EA', card: '#F7FBF4', ink: '#102B1C', accent: '#1D5B3A', due: '#B2341F', received: '#16623B', seal: '#E0A526' },
];

export function ThemePicker() {
  const { theme, setTheme, strings: s } = useApp();

  const labelFor = (id: ThemeId) => {
    switch (id) {
      case 'frosted': return { name: s.themeFrosted, desc: s.themeFrostedDesc };
      case 'midnight': return { name: s.themeMidnight, desc: s.themeMidnightDesc };
      case 'kesar': return { name: s.themeKesar, desc: s.themeKesarDesc };
      case 'mandi': return { name: s.themeMandi, desc: s.themeMandiDesc };
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {SWATCHES.map((sw) => {
        const active = theme === sw.id;
        const copy = labelFor(sw.id);
        return (
          <button
            key={sw.id}
            type="button"
            aria-pressed={active}
            onClick={(ev) => {
              const rect = ev.currentTarget.getBoundingClientRect();
              setTheme(sw.id, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
            }}
            className="ds-tap relative overflow-hidden rounded-[var(--radius-lg)] border-2 p-3 text-left transition-transform active:scale-[0.98]"
            style={{
              background: sw.bg,
              borderColor: active ? sw.accent : 'var(--line)',
              color: sw.ink,
            }}
          >
            {/* Live miniature card preview */}
            <div
              className="mb-2.5 flex items-center justify-between rounded-[var(--radius-sm)] border p-2.5"
              style={{ background: sw.card, borderColor: sw.accent }}
            >
              <span className="ds-display ds-money text-sm font-semibold" style={{ color: sw.ink }}>
                {s.themePreviewSample}
              </span>
              <div className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: sw.received }} />
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: sw.due }} />
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: sw.seal }} />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{copy.name}</div>
                <div className="truncate text-[11px] opacity-80">{copy.desc}</div>
              </div>
              {active && (
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{ background: sw.accent, color: sw.id === 'midnight' ? '#0B1622' : '#FFFFFF' }}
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
