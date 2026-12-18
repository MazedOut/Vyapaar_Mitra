// OWNER: Tirth (apps/web). Thin Today route composing HeroNumber, Sparkline, StatChips, and SpeakSummary.
import { useCallback, useEffect, useState } from 'react';
import type { DaySummary } from '@vyapaar/core';
import { useApp } from '../app/Providers';
import { data } from '../config';
import { EmptyState, LeafDividerMotif, TodaySkeleton } from '../design/primitives';
import { useEngineState } from '../features/engine/store';
import { HeroNumber } from '../features/today/HeroNumber';
import { Sparkline } from '../features/today/Sparkline';
import { SpeakSummary } from '../features/today/SpeakSummary';
import { StatChips } from '../features/today/StatChips';

export default function Today() {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const next = await data.todaySummary();
      setSummary(next);
      setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <TodaySkeleton />;
  if (error || !summary) {
    return (
      <div className="p-4">
        <EmptyState
          illustration="ledger"
          title={s.loadErrorTitle}
          body={s.loadErrorBody}
          actionLabel={s.retry}
          onAction={() => void load()}
        />
      </div>
    );
  }

  const sparkPoints: [number, number, number] = [summary.upi, summary.cash, summary.card];

  return (
    <div className="ds-scroll h-full overflow-y-auto">
      <div className="page space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="ds-display text-[length:var(--heading)]">{s.todayTitle}</h1>
          {lastUpdated && (
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {s.lastUpdatedLabel(lastUpdated)}
            </span>
          )}
        </div>
        <HeroNumber total={summary.total} entries={summary.entries} date={summary.date}>
          <Sparkline points={sparkPoints} />
        </HeroNumber>

        <LeafDividerMotif />

        <StatChips summary={summary} />

        <SpeakSummary summary={summary} />
        {!summary.entries && <EmptyState illustration="ledger" title={s.todayEmptyTitle}
          body={s.todayEmptyBody} actionLabel={s.goToMic} actionTo="/" />}
      </div>
    </div>
  );
}
