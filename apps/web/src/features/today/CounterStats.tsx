// OWNER: Tirth (apps/web). CounterStats: Sales, Collected today, Credit given with pastel icon containers.
import { useEffect, useState } from 'react';
import { BarChart3, BookOpen, Wallet } from 'lucide-react';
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

  const cards = [
    {
      label: s.todaySales,
      value: summary ? summary.total + summary.udhaarGiven - summary.udhaarBack : undefined,
      icon: BarChart3,
      bg: 'var(--stat-sales-bg)',
      ink: 'var(--stat-sales-ink)',
    },
    {
      label: s.todayCollected,
      value: summary ? summary.total : undefined,
      icon: Wallet,
      bg: 'var(--stat-collected-bg)',
      ink: 'var(--stat-collected-ink)',
    },
    {
      label: s.todayUdhaarGiven,
      value: summary ? summary.udhaarGiven : undefined,
      icon: BookOpen,
      bg: 'var(--stat-credit-bg)',
      ink: 'var(--stat-credit-ink)',
    },
  ];

  return (
    <div className="counter-stats grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-4" aria-busy={!summary}>
      {cards.map(({ label, value, icon: Icon, bg, ink }) => (
        <div
          key={label}
          className={
            value !== undefined
              ? 'note kj-tilt flex items-center justify-between gap-3 px-4 py-4'
              : 'ds-skeleton min-h-[92px]'
          }
        >
          {value !== undefined && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </p>
                <CountUp
                  className="ds-money mt-1 block whitespace-nowrap text-[clamp(22px,2.1vw,30px)] leading-tight"
                  value={value}
                />
              </div>
              <span
                aria-hidden="true"
                className="grid h-12 w-12 shrink-0 place-items-center rounded-[15px] sm:h-[50px] sm:w-[50px]"
                style={{ background: bg, color: ink }}
              >
                <Icon className="h-6 w-6" strokeWidth={1.75} />
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
