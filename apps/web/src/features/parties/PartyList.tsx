// OWNER: Tirth (apps/web). PartyList with axis-safe pull-to-refresh, single open swiped row, skeleton, empty & error states.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { KhataScoreResult, PartyBalance } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { api, data, SHOP_ID } from '../../config';
import { CountUp } from '../../design/motion/CountUp';
import { reminderFor } from './reminder';
import { Stagger } from '../../design/motion/Stagger';
import { Amount, Button, EmptyState, PartyListSkeleton, Sheet } from '../../design/primitives';
import { PaintedBand } from '../../design/primitives/Editorial';
import { useEngineState } from '../engine/store';
import { PartyFilters, type PartyFilter } from './PartyFilters';
import { PartyRow } from './PartyRow';
import { visibleCustomers } from '../auth/visible';

export function PartyList({
  type,
  headerSlot,
  footer,
  partyPredicate,
  hideSummaryIsland = false,
  hideRemindAll = false,
}: {
  type: 'customer' | 'supplier';
  headerSlot?: ReactNode;
  footer?: ReactNode;
  partyPredicate?: (p: PartyBalance) => boolean;
  hideSummaryIsland?: boolean;
  hideRemindAll?: boolean;
}) {
  const { strings: s } = useApp();
  const { dataVersion, memory } = useEngineState();
  const [review, setReview] = useState(false);
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [pull, setPull] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const swipingRowRef = useRef(false);
  const pullStartRef = useRef<{ x: number; y: number; axis: 'none' | 'x' | 'y' } | null>(null);
  const [rows, setRows] = useState<PartyBalance[]>([]);
  const [scoresById, setScoresById] = useState<Map<string, KhataScoreResult>>(new Map());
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
      const [next, scoresRes] = await Promise.all([
        data.balances(type),
        type === 'customer' ? api.khataScores({ shopId: SHOP_ID }).catch(() => null) : Promise.resolve(null),
      ]);
      setRows(await visibleCustomers(next, type));
      if (scoresRes) {
        setScoresById(new Map(scoresRes.scores.map((sc) => [sc.partyId, sc])));
      } else if (type !== 'customer') {
        setScoresById(new Map());
      }
      setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }));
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
    let list = partyPredicate ? rows.filter(partyPredicate) : [...rows];
    if (debounced) {
      list = list.filter((p) => p.name.toLowerCase().includes(debounced) || (p.phone ?? '').includes(debounced));
    }
    if (filter === 'most_due') {
      list.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    } else if (filter === 'recent') {
      // Sorts by oldest due until PartyBalance exposes lastActivityAt (requested in requests/tirth.md).
      list.sort((a, b) => (a.oldestDue ?? '9999').localeCompare(b.oldestDue ?? '9999') || b.balance - a.balance);
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [rows, partyPredicate, debounced, filter]);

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
    <div
      className="ds-scroll relative h-full overflow-y-auto overscroll-contain"
      onScroll={() => {
        if (openRowId) setOpenRowId(null);
      }}
      onTouchStart={(ev) => {
        if (swipingRowRef.current || openRowId !== null || ev.currentTarget.scrollTop !== 0) {
          pullStartRef.current = null;
          return;
        }
        const t = ev.touches[0];
        pullStartRef.current = t ? { x: t.clientX, y: t.clientY, axis: 'none' } : null;
      }}
      onTouchMove={(ev) => {
        const st = pullStartRef.current;
        if (!st || swipingRowRef.current || openRowId !== null || ev.currentTarget.scrollTop > 0) return;
        const t = ev.touches[0];
        if (!t) return;
        const dx = t.clientX - st.x;
        const dy = t.clientY - st.y;
        if (st.axis === 'none') {
          if (Math.hypot(dx, dy) < 8) return;
          st.axis = Math.abs(dy) > Math.abs(dx) * 1.2 && dy > 0 ? 'y' : 'x';
        }
        if (st.axis !== 'y') return;
        setPull(Math.max(0, Math.min(72, dy / 2)));
      }}
      onTouchCancel={() => {
        setPull(0);
        pullStartRef.current = null;
      }}
      onTouchEnd={() => {
        const triggered = pull >= 48 && !refreshing && pullStartRef.current?.axis === 'y';
        pullStartRef.current = null;
        setPull(0);
        if (triggered) void load(true);
      }}
    >
      {pull > 0 && (
        <div
          className="pointer-events-none absolute inset-x-0 top-2 z-10 text-center text-xs font-semibold"
          style={{ color: 'var(--ink-muted)' }}
        >
          {s.refreshLabel}
        </div>
      )}

      <PaintedBand className="-mb-2" />
      <div className="page pull space-y-5" style={{ transform: pull ? `translateY(${pull}px)` : undefined }}>
        {headerSlot}
        {!hideSummaryIsland && (
          <section className="island ds-reveal p-6">
            <div className="ds-aurora" aria-hidden="true" />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              <h1 className="ds-editorial text-xl">{type === 'customer' ? s.totalReceivable : s.totalPayable}</h1>
              <span className="text-sm">{s.partiesCount(rows.length)}</span>
            </div>
            <CountUp className="ds-money relative my-4 block text-[length:var(--display)] leading-tight" value={totalDue} />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              {!hideRemindAll && (
                <Button disabled={!totalDue || !memory} onClick={() => setReview(true)}>
                  {s.remindAll}
                </Button>
              )}
              {lastUpdated && (
                <span className="text-xs opacity-80">{s.lastUpdatedLabel(lastUpdated)}</span>
              )}
            </div>
          </section>
        )}

        {review && (
          <Sheet open onClose={() => setReview(false)} labelledBy="reminder-title">
            <h2 id="reminder-title" className="ds-display text-xl">{s.remindAll}</h2>
            <p className="ds-editorial my-3">{s.reviewReminders}</p>
            {rows.filter((p) => p.balance > 0).map((p) => {
              const href = reminderFor(p, memory, s);
              return (
                <div key={p.id} className="my-2 flex flex-wrap items-center justify-between gap-2">
                  <span>{p.name} · <Amount value={p.balance} /></span>
                  {href ? (
                    <a className="ds-tap inline-flex items-center underline" href={href} target="_blank" rel="noreferrer">
                      {s.sendWhatsApp}
                    </a>
                  ) : (
                    <span className="text-xs">{s.missingPhoneHint}</span>
                  )}
                </div>
              );
            })}
            <Button fullWidth variant="outline" onClick={() => setReview(false)}>{s.close}</Button>
          </Sheet>
        )}

        <div className="h-px w-full" style={{ background: 'var(--hairline)' }} aria-hidden="true" />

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
                <PartyRow
                  party={party}
                  creditLimit={limitById.get(party.id)}
                  khataScore={type === 'customer' ? scoresById.get(party.id) : undefined}
                  memory={memory}
                  isOpen={openRowId === party.id}
                  onOpenChange={(open) => setOpenRowId(open ? party.id : null)}
                  onSwipeStateChange={(swiping) => {
                    swipingRowRef.current = swiping;
                  }}
                />
              </Stagger>
            ))}
          </div>
        )}
        {footer}
      </div>
    </div>
  );
}
