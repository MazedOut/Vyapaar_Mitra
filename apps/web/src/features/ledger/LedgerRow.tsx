// OWNER: Tirth (apps/web). LedgerRow on ruled khata paper with running balance and undone stamp.
import type { LedgerEntry } from '@vyapaar/core';
import { formatInr } from '../../i18n/strings';
import { CountUp } from '../../design/motion/CountUp';
import { useApp } from '../../app/Providers';
import {
  Amount,
  Badge,
  CardMark,
  CashMark,
  Surface,
  UdhaarMark,
  UpiMark,
} from '../../design/primitives';

export function LedgerRow({
  entry,
  runningBalance,
}: {
  entry: LedgerEntry;
  runningBalance: number;
}) {
  const { strings: s } = useApp();
  const isUndone = entry.status === 'undone';
  const isReceived = entry.kind === 'payment_in' || entry.kind === 'payment_out';
  const accent = isUndone ? 'var(--ink-muted)' : isReceived ? 'var(--received)' : 'var(--due)';

  const methodIcon = (m: 'upi' | 'cash' | 'card' | 'udhaar') => {
    switch (m) {
      case 'upi': return <UpiMark className="h-3 w-3" />;
      case 'cash': return <CashMark className="h-3 w-3" />;
      case 'card': return <CardMark className="h-3 w-3" />;
      case 'udhaar': return <UdhaarMark className="h-3 w-3" />;
    }
  };

  const methodLabel = (m: 'upi' | 'cash' | 'card' | 'udhaar') => {
    switch (m) {
      case 'upi': return s.methodUpi;
      case 'cash': return s.methodCash;
      case 'card': return s.methodCard;
      case 'udhaar': return s.methodUdhaar;
    }
  };

  return (
    <Surface
      variant="paper"
      className="ds-ruled kj-tilt p-4 pl-12"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: accent }}
            aria-hidden="true"
          />
          <span>
            {new Date(entry.at).toLocaleString('en-IN', {
              day: 'numeric',
              month: 'short',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </span>
          {isUndone && <Badge tone="neutral">{s.undoneBadge}</Badge>}
        </div>
        <Amount
          value={entry.total}
          tone={isUndone ? 'muted' : isReceived ? 'received' : 'due'}
          strikethrough={isUndone}
          size="lg"
        />
      </div>

      <p
        className={`mt-1 text-sm font-medium ${isUndone ? 'line-through' : ''}`}
        style={{ color: 'var(--ink)' }}
      >
        {entry.text}
      </p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {entry.splits.map((sp, i) => (
            <span
              key={`${sp.method}-${i}`}
              className="ds-money inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
              style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)', color: 'var(--ink-muted)' }}
            >
              {methodIcon(sp.method)}
              <span>
                {methodLabel(sp.method)} {formatInr(sp.amount)}
              </span>
            </span>
          ))}
        </div>
        <span className="ds-money text-xs" style={{ color: 'var(--ink-muted)' }}>
          {s.runningBalance}: <CountUp value={runningBalance} />
        </span>
      </div>
    </Surface>
  );
}
