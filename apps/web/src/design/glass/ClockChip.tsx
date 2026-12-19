// OWNER: Tirth (apps/web). ClockChip showing local time + device time-zone city (never hard-coded).
import { useEffect, useState } from 'react';

function resolveCity(shopCity?: string): string {
  const cleaned = shopCity?.trim();
  if (cleaned) return cleaned;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const leaf = tz.split('/').pop();
    return leaf ? leaf.replace(/_/g, ' ') : '';
  } catch {
    return '';
  }
}

function formatNow(): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return '';
  }
}

export function ClockChip({ city }: { city?: string }) {
  const [time, setTime] = useState(formatNow);
  const place = resolveCity(city);

  useEffect(() => {
    const update = () => {
      if (!document.hidden) setTime(formatNow());
    };
    const id = window.setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  if (!time) return null;
  return (
    <span className="kj-glass-nav kj-clock-chip hidden lg:inline-flex" aria-live="off">
      <span className="tabular-nums">{time}</span>
      {place && (
        <>
          <span aria-hidden="true">·</span>
          <span>{place}</span>
        </>
      )}
    </span>
  );
}
