// OWNER: Tirth (apps/web). PartyList feature for Customers and Suppliers (debounced search, filters, skeleton, empty, error).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PartyBalance } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { Stagger } from '../../design/motion/Stagger';
import { Amount, EmptyState, LeafDividerMotif, PartyListSkeleton, Surface } from '../../design/primitives';
import { useEngineState } from '../engine/store';
import { PartyFilters, type PartyFilter } from './PartyFilters';
import { PartyRow } from './PartyRow';

export function PartyList({ type }: { type: 'customer' | 'supplier' }) {
  const { strings: s } = useApp();
  const { dataVersion, memory } = useEngineState();
  const [rows, setRows] = useState<PartyBalance[]>([]);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<PartyFilter>('most_due');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query.trim().toLowerCase()), 180);
    return () => window.clearTimeout(id);
  }, [query]);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(false);
    try {
      const next = await data.balances(type);
      setRows(next);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [type]);

  useEffect(() => {
    void load(false);
  }, [load, dataVersion]);

  const limitById = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of memory?.parties ?? []) {
      if (typeof p.creditLimit === 'number') map.set(p.id, p.creditLimit);
    }
    return map;
  }, [memory]);

  const filtered = useMemo(() => {
    let list = [...rows];
    if (debounced) {
      list = list.filter((p) => p.name.toLowerCase().includes(debounced) || (p.phone ?? '').includes(debounced));
    }
    if (filter === 'most_due') {
      list.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    } else if (filter === 'recent') {
      list.sort((a, b) => (b.oldestDue ?? '').localeCompare(a.oldestDue ?? '') || b.id.localeCompare(a.id));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [rows, debounced, filter]);

  const totalDue = useMemo(() => rows.reduce((sum, p) => sum + Math.max(0, p.balance), 0), [rows]);

  if (loading) return <PartyListSkeleton />;
  if (error) {
    return (
      <div className="p-4">
        <EmptyState
          illustration="ledger"
          title={s.loadErrorTitle}
          body={s.loadErrorBody}
          actionLabel={s.retry}
          onAction={() => void load(true)}
        />
      </div>
    );
  }

  return (
    <div className="ds-scroll ds-ruled-subtle h-full overflow-y-auto p-3.5 pb-6">
      <div className="mx-auto max-w-2xl space-y-3.5">
        <Surface variant="frost" className="ds-reveal p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                {type === 'customer' ? s.totalReceivable : s.totalPayable}
              </div>
              <Amount value={totalDue} tone={totalDue > 0 ? 'due' : 'received'} size="hero" className="mt-1 block text-3xl" />
            </div>
            <div className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              {s.partiesCount(rows.length)}
            </div>
          </div>
        </Surface>

        <LeafDividerMotif />

        {rows.length > 0 && (
          <PartyFilters
            query={query}
            onQueryChange={setQuery}
            filter={filter}
            onFilterChange={setFilter}
            onRefresh={() => void load(true)}
            refreshing={refreshing}
          />
        )}

        {rows.length === 0 ? (
          <EmptyState
            illustration="ledger"
            title={type === 'customer' ? s.noCustomersTitle : s.noSuppliersTitle}
            body={type === 'customer' ? s.noCustomersBody : s.noSuppliersBody}
            actionLabel={s.goToMic}
            actionTo="/"
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            illustration="ledger"
            title={s.noMatchesTitle}
            body={s.noMatchesBody}
            actionLabel={s.clearSearch}
            onAction={() => {
              setQuery('');
              setFilter('all');
            }}
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((party, i) => (
              <Stagger key={party.id} index={i}>
                <PartyRow party={party} creditLimit={limitById.get(party.id)} memory={memory} />
              </Stagger>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
