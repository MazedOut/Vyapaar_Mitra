// OWNER: Tirth (apps/web). Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md.
// Settings: what this shop has taught Mitra. Live from the API; the IndexedDB copy when offline.
import { useEffect, useState } from 'react';
import type { LearnedRow, LearningStatus } from '@vyapaar/api-client';
import { useApp } from '../../app/Providers';
import { api, SHOP_ID } from '../../config';
import { useEngineState } from '../engine/store';
import { cacheLearned, cachedLearned } from './cache';

export function LearnedList() {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [rows, setRows] = useState<LearnedRow[] | undefined>();
  const [status, setStatus] = useState<LearningStatus | 'offline' | undefined>();

  useEffect(() => {
    let live = true;
    api.learned(SHOP_ID)
      .then((r) => {
        if (!live) return;
        setRows(r.rows);
        setStatus(r.learning);
        void cacheLearned(SHOP_ID, r.rows);
      })
      .catch(async (e: Error) => {
        if (!live) return;
        if (/005_learning/.test(e.message)) { setStatus('needs_migration_005'); setRows([]); return; }
        const cached = await cachedLearned(SHOP_ID);
        setRows(cached?.rows ?? []);
        setStatus('offline');
      });
    return () => { live = false; };
  }, [dataVersion]);

  const shown = (rows ?? []).filter((r) => r.learnable).sort((a, b) => b.count - a.count);
  return (
    <div className="space-y-2 text-sm" data-testid="learned-list">
      <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{s.learnedHint}</p>
      {status === 'needs_migration_005' && <p style={{ color: 'var(--due)' }}>{s.setupNoLearning}</p>}
      {status === 'offline' && <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{s.learnedOffline}</p>}
      {rows && !shown.length && status !== 'needs_migration_005' && <p style={{ color: 'var(--ink-muted)' }}>{s.learnedEmpty}</p>}
      <ul className="space-y-1">
        {shown.map((r) => (
          <li key={`${r.field}-${r.phrase}-${r.value}`} className="flex items-center justify-between gap-2">
            <span>"{r.phrase}" = {r.label}</span>
            <span className="text-xs font-semibold" style={{ color: r.trusted ? 'var(--received)' : 'var(--ink-muted)' }}>
              {r.trusted ? s.learnedTrusted : s.learnedOnce(r.count)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
