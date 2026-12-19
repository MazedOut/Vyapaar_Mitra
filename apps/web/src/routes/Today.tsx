// OWNER: Tirth (apps/web). Thin Today route composing HeroNumber, Sparkline, StatChips, and SpeakSummary.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { DaySummary } from '@vyapaar/core';
import type { DailySummaryResponse } from '@vyapaar/api-client';
import { useApp } from '../app/Providers';
import { api, data, SHOP_ID, USER_ID } from '../config';
import { EmptyState, TodaySkeleton } from '../design/primitives';
import { DiagramCard, FigCaption, PaintedBand } from '../design/primitives/Editorial';
import { useEngineState } from '../features/engine/store';
import { DailySummaryCard } from '../features/today/DailySummaryCard';
import { HeroNumber } from '../features/today/HeroNumber';
import { Sparkline } from '../features/today/Sparkline';
import { SpeakSummary } from '../features/today/SpeakSummary';
import { StatChips } from '../features/today/StatChips';

export default function Today() {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [detailed, setDetailed] = useState<DailySummaryResponse | null>(null);
  const [detailedLoading, setDetailedLoading] = useState(false);
  const [detailedError, setDetailedError] = useState<string | null>(null);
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

  const loadDetailed = useCallback(async () => {
    setDetailedLoading(true);
    setDetailedError(null);
    try {
      const res = await api.dailySummary({ shopId: SHOP_ID, userId: USER_ID });
      setDetailed(res);
    } catch (err) {
      setDetailedError(err instanceof Error ? err.message : 'Daily summary load nahi hua.');
    } finally {
      setDetailedLoading(false);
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
      <PaintedBand className="-mb-2" />
      <div className="page space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="ds-display text-[length:var(--heading)]">{s.todayTitle}</h1>
          {lastUpdated && (
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {s.lastUpdatedLabel(lastUpdated)}
            </span>
          )}
        </div>
        <HeroNumber total={summary.total} entries={summary.entries} date={summary.date} />

        <figure>
          <DiagramCard>
            <Sparkline points={sparkPoints} />
          </DiagramCard>
          <FigCaption num={1} text={s.splitBarLabel} />
        </figure>

        <StatChips summary={summary} />

        <SpeakSummary summary={summary} />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={detailedLoading}
            onClick={() => void loadDetailed()}
            className="kj-btn-filled disabled:opacity-50"
          >
            {detailedLoading ? 'Loading…' : 'Daily Summary'}
          </button>
          <Link
            to="/customers"
            className="kj-btn-primary"
          >
            Customer Insights →
          </Link>
        </div>

        {detailedError && (
          <p role="alert" className="text-xs" style={{ color: 'var(--due)' }}>
            {detailedError}
          </p>
        )}

        {detailed && <DailySummaryCard data={detailed} onClose={() => setDetailed(null)} />}

        {!summary.entries && <EmptyState illustration="ledger" title={s.todayEmptyTitle}
          body={s.todayEmptyBody} actionLabel={s.goToMic} actionTo="/" />}
      </div>
    </div>
  );
}
