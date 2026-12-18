// OWNER: Tirth (apps/web). PartyList feature for Customers and Suppliers (debounced search, filters, skeleton, empty, error).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PartyBalance } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { CountUp } from '../../design/motion/CountUp';
import { reminderFor } from './reminder';
import { Stagger } from '../../design/motion/Stagger';
import { Amount, Button, EmptyState, LeafDividerMotif, PartyListSkeleton, Sheet } from '../../design/primitives';
import { useEngineState } from '../engine/store';
import { PartyFilters, type PartyFilter } from './PartyFilters';
import { PartyRow } from './PartyRow';

export function PartyList({ type }: { type: 'customer' | 'supplier' }) {
  const { strings: s } = useApp();
  const { dataVersion, memory } = useEngineState();
  const [review, setReview] = useState(false);
  const [pull, setPull] = useState(0);
  const startY = useRef<number | null>(null);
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
    <div className="ds-scroll h-full overflow-y-auto overscroll-contain"
      onTouchStart={ev => {
        startY.current = ev.currentTarget.scrollTop === 0 ? ev.touches[0].clientY : null;
      }}
      onTouchMove={ev => {
        if (startY.current === null || ev.currentTarget.scrollTop > 0) return;
        setPull(Math.max(0, Math.min(72, (ev.touches[0].clientY - startY.current) / 2)));
      }}
      onTouchCancel={() => { setPull(0); startY.current = null; }}
      onTouchEnd={() => {
        startY.current = null;
        if (pull >= 48 && !refreshing) void load(true);
        setPull(0);
      }}
    >
      {pull > 0 && <div className="absolute inset-x-0 text-center text-sm">{s.refreshLabel}</div>}
      <div className="page space-y-5 pull" style={{ transform: pull ? `translateY(${pull}px)` : undefined }}>
        <section className="island ds-reveal p-6">
          <div className="ds-aurora" aria-hidden="true" />
          <div className="relative flex flex-wrap justify-between gap-2 items-center">
            <h1 className="ds-editorial text-xl">{type === 'customer' ? s.totalReceivable : s.totalPayable}</h1>
            <span className="text-sm">{s.partiesCount(rows.length)}</span>
          </div>
          <CountUp className="relative ds-money block text-[length:var(--display)] leading-tight my-4" value={totalDue} />
          <Button disabled={!totalDue || !memory} className="relative" onClick={() => setReview(true)}>
            {s.remindAll}
          </Button>
        </section>
        {review && <Sheet open onClose={() => setReview(false)} labelledBy="reminder-title">
          <h2 id="reminder-title" className="ds-display text-xl">{s.remindAll}</h2>
          <p className="ds-editorial my-3">{s.reviewReminders}</p>
          {rows.filter(p => p.balance > 0).map(p => {
            const href = reminderFor(p, memory, s);
            return <div key={p.id} className="my-2 flex flex-wrap items-center justify-between gap-2">
              <span>{p.name} · <Amount value={p.balance}/></span>
              {href ? <a className="ds-tap inline-flex items-center underline" href={href} target="_blank" rel="noreferrer">{s.sendWhatsApp}</a>
                : <span className="text-xs">{s.missingPhoneHint}</span>}
            </div>;
          })}
          <Button fullWidth variant="outline" onClick={() => setReview(false)}>{s.close}</Button>
        </Sheet>}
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
          <div className="parties space-y-3">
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
