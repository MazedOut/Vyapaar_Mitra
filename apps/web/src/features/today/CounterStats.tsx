// OWNER: Tirth. DaySummary.total is the day's receipts, including debt repayments.
import { useEffect, useState } from 'react';
import type { DaySummary } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { CountUp } from '../../design/motion/CountUp';
import { useEngineState } from '../engine/store';

export function CounterStats() {
  const { strings: s } = useApp();
  const { dataVersion } = useEngineState();
  const [summary, setSummary] = useState<DaySummary>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    setError(false);
    data.todaySummary().then(day => { if (current) setSummary(day); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [attempt, dataVersion]);
  if (error) return <button className="ds-tap text-sm" onClick={() => retry(n => n + 1)}>
    {s.loadErrorTitle} · {s.retry}
  </button>;
  const values = summary && [summary.total + summary.udhaarGiven - summary.udhaarBack, summary.total, summary.udhaarGiven];
  return <div className="counter-stats grid grid-cols-3 gap-2 sm:gap-4" aria-busy={!summary}>
    {[s.todaySales, s.todayCollected, s.todayUdhaarGiven].map((label, i) =>
      <div key={label} className={values ? 'note kj-tilt' : 'ds-skeleton'}>
        {values && <><p>{label}</p><CountUp className="ds-money" value={values[i]} /></>}
      </div>)}
  </div>;
}
