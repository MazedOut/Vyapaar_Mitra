// Sticky, horizontally scrollable filter bar synced to URL query parameters.
import type { ReactNode } from 'react';
import type { DateRangeKey } from '@vyapaar/core';
import { Chip } from '../../design/primitives';

export interface SharedFilterState {
  range: DateRangeKey;
  from: string;
  to: string;
  compare: boolean;
}

const RANGES: { id: DateRangeKey; label: string }[] = [
  { id: 'today', label: 'Aaj' },
  { id: '7d', label: '7 din' },
  { id: '30d', label: '30 din' },
  { id: 'month', label: 'Is mahina' },
  { id: 'custom', label: 'Custom' },
];

export function SharedFilterBar({
  value,
  onChange,
  extra,
}: {
  value: SharedFilterState;
  onChange: (patch: Partial<SharedFilterState>) => void;
  extra?: ReactNode;
}) {
  return (
    <div
      className="sticky top-0 z-20 -mx-1 border-b px-1 py-2.5 backdrop-blur-md"
      style={{
        background: 'color-mix(in srgb, var(--canvas) 88%, transparent)',
        borderColor: 'var(--line-subtle)',
      }}
    >
      <div className="ds-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {RANGES.map((r) => (
          <Chip
            key={r.id}
            active={value.range === r.id}
            onClick={() => onChange({ range: r.id })}
            className="shrink-0 whitespace-nowrap"
          >
            {r.label}
          </Chip>
        ))}

        <button
          type="button"
          aria-pressed={value.compare}
          onClick={() => onChange({ compare: !value.compare })}
          className="ds-tap inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
          style={{
            borderColor: value.compare ? 'var(--accent-fill)' : 'var(--line)',
            background: value.compare ? 'var(--accent-soft, var(--surface-2))' : 'var(--surface-solid)',
            color: value.compare ? 'var(--ink)' : 'var(--ink-muted)',
          }}
        >
          <span>{value.compare ? '✓' : '○'}</span>
          <span>Pichle period se compare</span>
        </button>

        {extra}
      </div>

      {value.range === 'custom' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
            From
            <input
              type="date"
              value={value.from}
              onChange={(e) => onChange({ from: e.target.value })}
              className="rounded-lg border px-2 py-1 text-xs"
              style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
            />
          </label>
          <label className="flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
            To
            <input
              type="date"
              value={value.to}
              onChange={(e) => onChange({ to: e.target.value })}
              className="rounded-lg border px-2 py-1 text-xs"
              style={{ borderColor: 'var(--line)', background: 'var(--surface-solid)', color: 'var(--ink)' }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
