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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const next = await data.todaySummary();
      setSummary(next);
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

  if (summary.entries === 0) {
    return (
      <div className="ds-ruled-subtle flex h-full items-center justify-center">
        <EmptyState
          illustration="ledger"
          title={s.todayEmptyTitle}
          body={s.todayEmptyBody}
          actionLabel={s.goToMic}
          actionTo="/"
        />
      </div>
    );
  }

  const sparkPoints = [
    summary.upi,
    summary.cash,
    summary.card,
    summary.udhaarBack,
    summary.total,
  ];

  return (
    <div className="ds-scroll ds-ruled-subtle h-full overflow-y-auto p-3.5 pb-6">
      <div className="mx-auto max-w-2xl space-y-4">
        <HeroNumber total={summary.total} entries={summary.entries} date={summary.date}>
          <Sparkline points={sparkPoints} />
        </HeroNumber>

        <LeafDividerMotif />

        <StatChips summary={summary} />

        <SpeakSummary summary={summary} />
      </div>
    </div>
  );
}
