// Shared chart card: title + one-line computed Hinglish insight + chart-type menu (bar/line/area) + CSV download.
import { useState, type ReactNode } from 'react';
import { Download, MoreHorizontal } from 'lucide-react';
import { Surface } from '../../design/primitives';

export type ChartMode = 'area' | 'bar' | 'line';

export function ChartCard({
  title,
  insight,
  modes,
  mode,
  onModeChange,
  onExportCsv,
  index = 0,
  children,
}: {
  title: string;
  insight: string;
  modes?: ChartMode[];
  mode?: ChartMode;
  onModeChange?: (next: ChartMode) => void;
  onExportCsv?: () => void;
  index?: number;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const hasMenu = Boolean((modes && modes.length > 1 && onModeChange) || onExportCsv);

  return (
    <Surface
      variant="solid"
      className="ds-reveal relative space-y-2.5 p-4"
      style={{ animationDelay: `${index * 55}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            {title}
          </h3>
          <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--ink-muted)' }}>
            {insight}
          </p>
        </div>
        {hasMenu && (
          <div className="relative shrink-0">
            <button
              type="button"
              aria-label={`${title} options`}
              onClick={() => setMenuOpen((v) => !v)}
              className="ds-tap grid h-8 w-8 place-items-center rounded-full border"
              style={{ borderColor: 'var(--line)', color: 'var(--ink-muted)', background: 'var(--surface-2)' }}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-9 z-30 min-w-[144px] rounded-xl border p-1.5 text-xs shadow-lg"
                style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {modes && modes.length > 1 && onModeChange && (
                  <div className="mb-1 flex gap-1 border-b pb-1.5" style={{ borderColor: 'var(--line-subtle)' }}>
                    {modes.map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onModeChange(m);
                          setMenuOpen(false);
                        }}
                        className="flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold capitalize"
                        style={{
                          background: mode === m ? 'var(--accent-fill)' : 'transparent',
                          color: mode === m ? 'var(--accent-on-fill)' : 'var(--ink-muted)',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                {onExportCsv && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onExportCsv();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-medium hover:opacity-80"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CSV
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {children}
    </Surface>
  );
}
