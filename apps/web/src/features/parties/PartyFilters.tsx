// OWNER: Tirth (apps/web). Search + filter chips (All, Most due, Recent) + manual refresh feel.
import { RefreshCw, Search, X } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { Chip } from '../../design/primitives';

export type PartyFilter = 'all' | 'most_due' | 'recent';

export function PartyFilters({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  onRefresh,
  refreshing,
}: {
  query: string;
  onQueryChange: (v: string) => void;
  filter: PartyFilter;
  onFilterChange: (f: PartyFilter) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { strings: s } = useApp();

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--ink-muted)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={s.search}
            aria-label={s.search}
            className="ds-tap w-full rounded-full border pl-10 pr-10 text-base focus:border-[var(--accent)]"
            style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label={s.clearSearch}
              className="ds-tap grid place-items-center absolute right-0 top-1/2 -translate-y-1/2 rounded-full p-2"
              style={{ color: 'var(--ink-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label={s.refreshLabel}
          className="ds-tap flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-95"
          style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink-muted)' }}
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group">
        <Chip active={filter === 'all'} onClick={() => onFilterChange('all')}>
          {s.filterAll}
        </Chip>
        <Chip active={filter === 'most_due'} tone="due" onClick={() => onFilterChange('most_due')}>
          {s.filterMostDue}
        </Chip>
        <Chip active={filter === 'recent'} tone="accent" onClick={() => onFilterChange('recent')}>
          {s.filterRecent}
        </Chip>
      </div>
    </div>
  );
}
