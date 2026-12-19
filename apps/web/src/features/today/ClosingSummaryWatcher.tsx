// OWNER: Tirth (apps/web). Automatically opens the Daily Summary card once per day at the closing time set in Settings.
import { useEffect, useState } from 'react';
import type { DailySummaryResponse } from '@vyapaar/api-client';
import { useApp } from '../../app/Providers';
import { api, SHOP_ID, USER_ID } from '../../config';
import { DailySummaryCard } from './DailySummaryCard';

const LAST_SHOWN_KEY = 'vyapaar-mitra:closing-summary-date:v1';

function todayKey(d = new Date()): string {
  return d.toLocaleDateString('en-CA');
}

function hhmmNow(d = new Date()): string {
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function ClosingSummaryWatcher() {
  const { closingTime } = useApp();
  const [summary, setSummary] = useState<DailySummaryResponse | null>(null);

  useEffect(() => {
    const check = () => {
      const now = new Date();
      if (hhmmNow(now) !== closingTime) return;
      const today = todayKey(now);
      try {
        if (window.localStorage.getItem(LAST_SHOWN_KEY) === today) return;
        window.localStorage.setItem(LAST_SHOWN_KEY, today);
      } catch {
        // Ignore storage errors and still attempt to show summary.
      }
      void api
        .dailySummary({ shopId: SHOP_ID, userId: USER_ID })
        .then((res) => setSummary(res))
        .catch(() => {
          // Ignore transient offline errors during background timer check.
        });
    };

    check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [closingTime]);

  if (!summary) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Closing daily summary"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.45)' }}
    >
      <div className="w-full max-w-md">
        <DailySummaryCard data={summary} onClose={() => setSummary(null)} />
      </div>
    </div>
  );
}
